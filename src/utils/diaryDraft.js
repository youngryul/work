/**
 * 저장하지 않은 일기 글의 기기 보관함 (사용자·날짜마다 하나).
 * 서버 동기화는 services/diaryDraftService.js가 맡는다.
 *
 * @typedef {object} LocalDiaryDraft
 * @property {string} content
 * @property {string} base 글을 고치기 시작할 때 저장돼 있던 일기
 * @property {string[]} [revs] 이 기기가 봤거나 보낸 서버 판 번호
 * @property {boolean} [synced] 서버에 같은 글이 올라가 있는지
 */

function getDraftKey(userId, date) {
  return `diary-draft:${userId}:${date}`
}

/**
 * @param {string} userId
 * @param {string} date YYYY-MM-DD
 * @returns {LocalDiaryDraft | null}
 */
export function readLocalDraft(userId, date) {
  try {
    const draft = JSON.parse(localStorage.getItem(getDraftKey(userId, date)))
    return typeof draft?.content === 'string' && typeof draft.base === 'string' ? draft : null
  } catch {
    return null
  }
}

/**
 * @param {string} userId
 * @param {string} date
 * @param {LocalDiaryDraft | null} draft null이면 지운다
 * @returns {boolean} 성공 여부 (저장 공간 부족 등으로 실패할 수 있다)
 */
export function writeLocalDraft(userId, date, draft) {
  try {
    if (draft) localStorage.setItem(getDraftKey(userId, date), JSON.stringify(draft))
    else localStorage.removeItem(getDraftKey(userId, date))
    return true
  } catch {
    return false
  }
}

/**
 * 이 기기의 임시 글과 서버의 임시 글 중 이어 쓸 글을 정한다.
 * 양쪽에서 따로 쓴 글은 하나를 버리지 않고 합친다.
 * @param {LocalDiaryDraft | null} local
 * @param {{ content: string, base: string, rev: string } | null} remote
 * @returns {{ content: string, base: string } | null}
 */
export function resolveDraft(local, remote) {
  // 이미 올린 글이라면 서버가 기준이다 (서버에 없으면 다른 기기에서 저장했거나 버린 것)
  if (!local || local.synced) return remote
  if (!remote || local.revs?.includes(remote.rev)) return local
  if (local.content.includes(remote.content)) return local
  if (remote.content.includes(local.content)) return remote
  return {
    content: `${local.content}\n\n--- 다른 기기에서 쓰던 글 ---\n${remote.content}`,
    base: local.base,
  }
}
