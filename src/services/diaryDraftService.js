import { supabase } from '../config/supabase.js'
import { readLocalDraft, resolveDraft, writeLocalDraft } from '../utils/diaryDraft.js'

/** 입력이 멈춘 뒤 서버에 올리기까지 기다리는 시간 */
const SYNC_DELAY_MS = 1500
/** 다시 열 때 이전 화면의 마지막 전송을 기다리는 최대 시간 */
const PENDING_WAIT_MS = 3000
const UNIQUE_VIOLATION = '23505'

/** 임시 글 동기화 상태 */
export const DRAFT_STATUS = {
  /** 이 기기에만 있음 (전송 전이거나 전송 실패) */
  LOCAL: 'local',
  /** 서버에도 있음 */
  SYNCED: 'synced',
  /** 다른 기기가 먼저 고쳐서 올리지 않음. 다시 열면 두 글을 합친다 */
  DIVERGED: 'diverged',
}

/** 화면을 닫은 뒤에도 끝나지 않은 전송: { [사용자:날짜]: Promise } */
const pendingSyncs = new Map()

function createRev() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

async function fetchRemoteDraft(userId, date) {
  const { data, error } = await supabase
    .from('diary_drafts')
    .select('content, base, rev')
    .eq('user_id', userId)
    .eq('date', date)
    .maybeSingle()
  if (error) throw error
  return data
}

/**
 * 이 기기가 아는 판일 때만 고친다.
 * @returns {Promise<boolean>} 다른 기기가 먼저 고쳤으면 false
 */
async function pushRemoteDraft(userId, date, draft, knownRevs, rev) {
  const row = { content: draft.content, base: draft.base, rev }
  if (knownRevs.length > 0) {
    const { data, error } = await supabase
      .from('diary_drafts')
      .update(row)
      .eq('user_id', userId)
      .eq('date', date)
      .in('rev', knownRevs)
      .select('rev')
    if (error) throw error
    if (data.length > 0) return true
  }

  const { error } = await supabase.from('diary_drafts').insert({ user_id: userId, date, ...row })
  if (error?.code === UNIQUE_VIOLATION) return false
  if (error) throw error
  return true
}

async function deleteRemoteDraft(userId, date, knownRevs) {
  if (knownRevs.length === 0) return
  const { error } = await supabase
    .from('diary_drafts')
    .delete()
    .eq('user_id', userId)
    .eq('date', date)
    .in('rev', knownRevs)
  if (error) throw error
}

/**
 * 한 날짜의 임시 글을 다루는 세션. 입력은 바로 기기에, 잠시 뒤 서버에 보관한다.
 * 서버에 실패해도 기기 보관은 유지된다.
 * @param {string} userId
 * @param {string} date YYYY-MM-DD
 * @param {(status: string) => void} onStatus
 */
export function createDiaryDraftSession(userId, date, onStatus) {
  const pendingKey = `${userId}:${date}`
  let draft = null // 지금 보관해야 할 글
  let syncedDraft = null // 서버에 있는 글 (draft와 같은 객체면 올릴 것이 없다)
  let revs = []
  let isDiverged = false
  let isClosed = false
  let timer = null
  let running = null

  const notify = (status) => {
    if (!isClosed) onStatus(status)
  }

  const persist = () =>
    writeLocalDraft(userId, date, draft && { ...draft, revs, synced: draft === syncedDraft })

  const runSync = async () => {
    try {
      while (!isDiverged && draft !== syncedDraft) {
        const target = draft
        if (target) {
          const rev = createRev()
          const knownRevs = revs
          // 응답을 못 받아도 내가 보낸 판임을 알 수 있도록 먼저 적어 둔다
          revs = [...revs.slice(0, 1), ...revs.slice(1).slice(-8), rev]
          persist()
          if (!(await pushRemoteDraft(userId, date, target, knownRevs, rev))) {
            revs = knownRevs
            isDiverged = true
            persist()
            notify(DRAFT_STATUS.DIVERGED)
            return
          }
          revs = [rev]
        } else {
          await deleteRemoteDraft(userId, date, revs)
          revs = []
        }
        syncedDraft = target
        persist()
      }
      if (draft && !isDiverged) notify(DRAFT_STATUS.SYNCED)
    } catch (error) {
      console.error('일기 임시 글 동기화 오류:', error)
      notify(DRAFT_STATUS.LOCAL)
    }
  }

  /** 기다리지 않고 바로 서버에 올린다 */
  const flush = () => {
    clearTimeout(timer)
    if (running) return running
    running = runSync().finally(() => {
      running = null
      if (pendingSyncs.get(pendingKey) === current) pendingSyncs.delete(pendingKey)
    })
    const current = running
    pendingSyncs.set(pendingKey, current)
    return current
  }

  const scheduleSync = () => {
    clearTimeout(timer)
    timer = setTimeout(flush, SYNC_DELAY_MS)
  }

  /**
   * 임시 글 보관. 빈 글이거나 저장된 일기와 같으면 지운다.
   * @param {string} content
   * @param {string} base
   * @returns {boolean} 기기 보관 성공 여부
   */
  const write = (content, base) => {
    draft = content.trim() && content !== base ? { content, base } : null
    const isStored = persist()
    notify(isDiverged ? DRAFT_STATUS.DIVERGED : DRAFT_STATUS.LOCAL)
    scheduleSync()
    return isStored
  }

  return {
    /**
     * 이어 쓸 임시 글을 불러온다. 서버 조회에 실패하면 이 기기의 글만 쓴다.
     * @returns {Promise<{ content: string, base: string } | null>}
     */
    async load() {
      const pending = pendingSyncs.get(pendingKey)
      if (pending) {
        await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, PENDING_WAIT_MS))])
      }

      let remote = null
      let isRemoteKnown = true
      try {
        remote = await fetchRemoteDraft(userId, date)
      } catch (error) {
        console.error('일기 임시 글 조회 오류:', error)
        isRemoteKnown = false
      }
      if (isClosed) return null

      const local = readLocalDraft(userId, date)
      isDiverged = false
      if (isRemoteKnown) {
        const resolved = resolveDraft(local, remote)
        draft = resolved && { content: resolved.content, base: resolved.base }
        // 서버 글과 같으면 다시 올리지 않는다
        const isSameAsRemote =
          remote && draft?.content === remote.content && draft.base === remote.base
        syncedDraft = isSameAsRemote ? draft : remote
        revs = remote ? [remote.rev] : []
      } else {
        draft = local && { content: local.content, base: local.base }
        syncedDraft = local?.synced ? draft : null
        revs = local?.revs ?? []
      }
      persist()
      if (draft !== syncedDraft) scheduleSync()
      notify(draft && draft === syncedDraft ? DRAFT_STATUS.SYNCED : DRAFT_STATUS.LOCAL)
      return draft
    },

    write,

    /**
     * 일기 저장에 성공한 뒤 임시 글을 정리한다. 저장하는 사이 더 쓴 글은 남긴다.
     * @param {string} savedContent
     */
    settle(savedContent) {
      if (draft) write(draft.content, savedContent)
      flush()
    },

    /** 임시 글을 버린다 */
    discard() {
      write('', '')
      flush()
    },

    hasDraft: () => draft !== null,
    flush,

    /** 화면을 나갈 때 호출. 남은 글을 바로 올린다. */
    close() {
      flush()
      isClosed = true
    },
  }
}
