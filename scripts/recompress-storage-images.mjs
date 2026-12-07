/**
 * Supabase Storage `images` 버킷의 큰 이미지를 WebP로 재압축해 같은 경로에 덮어쓴다.
 *
 * 왜: AI 일기 그림이 무압축 PNG(장당 약 2MB)로 쌓여 무료 플랜 1GB 한도를 넘었다.
 *     WebP(품질 80, 긴 변 1600px)로 바꾸면 장당 100~300KB (약 1/10).
 *
 * - 경로(키)를 그대로 두므로 공개 URL이 바뀌지 않는다 → DB 수정 불필요.
 *   (파일 이름은 .png 로 남지만 Content-Type 이 image/webp 라 브라우저·iOS 모두 정상 표시)
 * - WebP는 투명도를 지원하므로 투명 PNG도 배경이 깨지지 않는다.
 * - 덮어쓰기 전에 원본을 로컬 백업 폴더에 저장한다.
 * - 이미 WebP인 파일·작은 파일·GIF/SVG는 건너뛰므로 여러 번 실행해도 안전하다.
 *
 * 필요 환경 변수 (.env): VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage:
 *   npm run storage:recompress -- --dry-run --limit 20   # 20장만 변환해 보고 예상 절감량 출력 (업로드 안 함)
 *   npm run storage:recompress                           # 전체 실행
 *   옵션: --backup-dir <경로>  (기본: 저장소 바깥 ../posili-images-backup)
 *         --limit <n>          처리할 최대 파일 수
 */
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { createClient } from '@supabase/supabase-js'
import sharp from 'sharp'

const BUCKET = 'images'
const CONCURRENCY = 4
const MIN_SIZE_BYTES = 300 * 1024 // 이보다 작은 파일은 그대로 둔다
const MAX_EDGE_PX = 1600
const WEBP_QUALITY = 80
const MIN_SAVING_RATIO = 0.7 // 결과가 원본의 70% 이상이면 덮어쓰지 않는다
const TARGET_TYPES = ['image/png', 'image/jpeg', 'image/jpg']

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const argValue = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const limit = Number(argValue('--limit')) || Infinity
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const backupDir = path.resolve(argValue('--backup-dir') ?? path.join(repoRoot, '..', 'posili-images-backup'))

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseUrl || !serviceKey) {
  console.error('.env 에 VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.')
  console.error('(service role 키: Supabase 대시보드 > Project Settings > API Keys)')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })

/** 버킷 전체 파일을 재귀로 나열 */
async function listAllFiles(prefix = '') {
  const files = []
  const PAGE = 1000
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list(prefix, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(`목록 조회 실패 (${prefix || '/'}): ${error.message}`)

    for (const item of data) {
      const filePath = prefix ? `${prefix}/${item.name}` : item.name
      if (item.id === null) {
        files.push(...(await listAllFiles(filePath))) // id 가 없으면 폴더
      } else {
        files.push({
          path: filePath,
          size: item.metadata?.size ?? 0,
          mimetype: item.metadata?.mimetype ?? '',
        })
      }
    }
    if (data.length < PAGE) break
  }
  return files
}

/** @returns {Promise<{ status: 'done'|'skipped', before: number, after: number }>} */
async function processFile(file) {
  const { data: blob, error } = await supabase.storage.from(BUCKET).download(file.path)
  if (error) throw new Error(`다운로드 실패: ${error.message}`)
  const original = Buffer.from(await blob.arrayBuffer())

  const webp = await sharp(original)
    .rotate() // EXIF 회전 반영
    .resize({ width: MAX_EDGE_PX, height: MAX_EDGE_PX, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer()

  if (webp.length > original.length * MIN_SAVING_RATIO) {
    return { status: 'skipped', before: original.length, after: original.length }
  }
  if (dryRun) return { status: 'done', before: original.length, after: webp.length }

  // 원본 백업 후 같은 경로에 덮어쓰기
  const backupPath = path.join(backupDir, ...file.path.split('/'))
  await fs.mkdir(path.dirname(backupPath), { recursive: true })
  await fs.writeFile(backupPath, original)

  const { error: updateError } = await supabase.storage.from(BUCKET).update(file.path, webp, {
    contentType: 'image/webp',
    cacheControl: '3600',
    upsert: true,
  })
  if (updateError) throw new Error(`업로드 실패: ${updateError.message}`)

  return { status: 'done', before: original.length, after: webp.length }
}

const mb = (bytes) => `${(bytes / 1048576).toFixed(1)}MB`

async function main() {
  console.log(`'${BUCKET}' 버킷 파일 목록 조회 중...`)
  const all = await listAllFiles()
  const targets = all
    .filter((f) => TARGET_TYPES.includes(f.mimetype) && f.size >= MIN_SIZE_BYTES)
    .sort((a, b) => b.size - a.size) // 큰 파일부터
    .slice(0, limit)

  const totalBytes = all.reduce((s, f) => s + f.size, 0)
  const targetBytes = targets.reduce((s, f) => s + f.size, 0)
  console.log(`전체 ${all.length}개 ${mb(totalBytes)} / 대상 ${targets.length}개 ${mb(targetBytes)}`)
  console.log(dryRun ? '--dry-run: 변환만 해보고 업로드하지 않습니다.' : `원본 백업 위치: ${backupDir}`)

  const result = { done: 0, skipped: 0, before: 0, after: 0, failed: [] }
  let index = 0
  let finished = 0

  async function worker() {
    while (index < targets.length) {
      const file = targets[index++]
      try {
        const r = await processFile(file)
        result[r.status] += 1
        result.before += r.before
        result.after += r.after
      } catch (error) {
        result.failed.push({ path: file.path, message: error.message })
      }
      finished += 1
      process.stdout.write(`\r진행: ${finished}/${targets.length}  (${mb(result.before)} → ${mb(result.after)})`)
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))

  console.log(`\n\n${dryRun ? '변환 가능' : '변환 완료'} ${result.done}개, 효과 적어 건너뜀 ${result.skipped}개, 실패 ${result.failed.length}개`)
  console.log(`처리한 파일: ${mb(result.before)} → ${mb(result.after)} (절감 ${mb(result.before - result.after)})`)
  if (dryRun && targets.length > 0 && result.before > 0) {
    const ratio = result.after / result.before
    const projected = totalBytes - targetBytes + targetBytes * ratio
    console.log(`이 비율이면 버킷 전체 예상: ${mb(totalBytes)} → 약 ${mb(projected)}`)
  }
  for (const f of result.failed) console.log(`  실패: ${f.path} — ${f.message}`)
  if (result.failed.length > 0) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
