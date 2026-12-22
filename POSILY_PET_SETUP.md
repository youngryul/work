# 포실이펫 연동 (A안 · 연결 키 재사용)

데스크톱 펫(claudePet 저장소)을 포실이에 연결해 **오늘 할 일 보기 · 완료 체크 · 뽀모도로 기록**을 하는 기능이다.
인증은 Claude 연결과 같은 사용자별 연결 키(`psl_...`)를 쓴다. 키 설계는 [BACKLOG_MCP_KEYS_DESIGN.md](BACKLOG_MCP_KEYS_DESIGN.md) 참고.

| 구분 | 위치 |
|---|---|
| 서버 | `supabase/functions/pet-api/index.ts` |
| 키 검증·사용 한도 공용 모듈 | `supabase/functions/_shared/posiliKey.ts` (backlog-mcp 와 같이 씀) |
| DB 함수 | `supabase-pet-api.sql` (`award_jelly_for_user`) |
| 메모 테이블 | `supabase-memos.sql` (`memos`), 웹 화면은 `src/components/memo/MemoView.jsx` |
| 웹 안내 | 설정 › Claude 연결의 포실이펫 카드 (`ClaudeConnectionSettings.jsx`) |
| 상수 | `src/constants/posilyPet.js` (다운로드 링크) |

## 배포 순서

1. Supabase SQL Editor에서 `supabase-pet-api.sql` 실행
   - `award_jelly_for_user(p_user_id, ...)` 를 만들고, 기존 `award_jelly` 는 `auth.uid()` 를 넘겨 이 함수를 부르게 바꾼다.
   - 지급 규칙은 그대로라 웹·앱 동작은 바뀌지 않는다.
   - 메모 기능을 쓰려면 `supabase-memos.sql` 도 실행 (Edge Function 배포보다 먼저)
2. Edge Function 배포 (공용 모듈을 쓰게 바뀐 backlog-mcp 도 같이 다시 배포)
   ```bash
   supabase functions deploy pet-api --no-verify-jwt
   supabase functions deploy backlog-mcp --no-verify-jwt
   ```
3. 설정 › Claude 연결에서 키를 발급하고 아래 `curl` 로 확인

```bash
curl -H "Authorization: Bearer psl_..." https://<project>.supabase.co/functions/v1/pet-api/today
```

## API

기본 주소: `https://<project>.supabase.co/functions/v1/pet-api`

- 인증: `Authorization: Bearer psl_...` **헤더만** 받는다 (URL 쿼리 키는 받지 않음).
- 한도: 키 하나당 펫 API 분당 60회 (Claude 도구 한도와 따로 센다).
- 오류 응답: `{ "error": { "code": "...", "message": "..." } }`

| 상태 | code | 뜻 |
|---|---|---|
| 401 | `invalid_key` | 키가 없거나 틀렸거나 폐기됨 → 펫은 "다시 연결" 화면으로 |
| 429 | `rate_limited` | 분당 한도 초과 |
| 400 | `bad_json`, `bad_duration`, `bad_task_id`, `bad_client_id`, `bad_memo_id`, `bad_content` | 요청 값 오류 |
| 404 | `task_not_found`, `not_found` | 할 일 없음 / 없는 경로 |
| 409 | `duplicate_session` | 같은 `clientId` 기록을 이미 저장함 → 펫은 성공으로 보고 대기열에서 지운다 |
| 500 | `server_error` | 서버 오류 → 잠시 후 재시도 |

### `GET /me`
연결 확인용. `{ "ok": true, "apiVersion": 1, "date": "2026-12-14", "accountId": "해시 32자" }`

- `accountId`: 계정 구분값 (사용자 id 의 해시). 펫이 다른 계정의 키로 바뀌었는지 알아내, 이전 계정에서 쓴 메모를 새 계정에 올리지 않는다.

### `GET /today`
오늘 할 일 (웹과 같은 순서: priority → 생성 순).

```json
{
  "date": "2026-12-14",
  "tasks": [
    {
      "id": "uuid",
      "title": "보고서 쓰기",
      "category": "작업",
      "categoryEmoji": "💼",
      "completed": false,
      "completedAt": null,
      "memoPreview": "메모 앞 80자",
      "timeSlot": "morning",
      "isKey": true
    }
  ]
}
```

### `POST /tasks/:id/complete`
본문 `{ "completed": true }` (생략하면 true). 완료하면 웹과 같이 젤리 1개(`task:<id>:<completedAt>` 로 중복 방지).

```json
{ "task": { "id": "uuid", "title": "...", "completed": true, "completedAt": 1765700000000 }, "jellyAwarded": 1 }
```

### `POST /study-sessions`
타이머가 끝났을 때 한 번 보낸다.

```json
{ "durationSeconds": 1500, "taskId": "uuid(선택)", "category": "study", "source": "study-timer", "clientId": "uuid(권장)" }
```

- `source`: `study-timer` (웹 포실이 타이머와 같음 → 할 일 달력·공부 시간 통계에 쌓임) 또는 `pomodoro` (뽀모도로 요약에만, 할 일 달력에서는 빠짐). 없거나 그 밖의 값은 `pomodoro` (옛 펫 호환). 포실이펫 v0.2.2부터 `study-timer` 를 보낸다.
- `category`: `book | study | exercise | coding` (그 밖의 값은 `study`).
- 날짜는 한국 시간 기준 오늘. 한 번에 최대 4시간.
- 젤리: 10분당 1개 (`study_session:<id>` 로 중복 방지).
- `clientId`: 펫이 기록마다 만든 uuid. 네트워크 오류로 다시 보내도 한 번만 저장된다 (2일간 유지).

```json
{
  "session": { "id": "uuid", "date": "2026-12-14", "durationSeconds": 1500, "category": "coding", "taskId": "uuid", "taskTitle": "보고서 쓰기" },
  "jellyAwarded": 2
}
```

### `PUT /memos/:id`
메모 저장. `:id` 는 펫이 만든 uuid 이고, 같은 id 로 다시 보내면 최신 내용으로 덮어쓴다.

```json
{ "content": "우유 사기", "color": "yellow", "createdAt": 1765700000000, "updatedAt": 1765700300000 }
```

- `color`: `yellow | green | pink | purple | blue | gray` (그 밖의 값은 `yellow`). 내용은 20,000자까지.
- 휴지통에 있는 메모는 저장 요청이 와도 되살아나지 않는다.

### `DELETE /memos/:id`
메모를 휴지통으로 옮긴다. 30일이 지난 휴지통 메모는 다음 삭제 요청 때 완전히 지운다. 서버에 없는 메모도 성공으로 답한다.

메모를 **읽는 API 는 없다.** 같은 키를 Claude 연결에도 쓰기 때문에, 읽기를 추가하려면 일기처럼 키마다 허용 스위치를 먼저 둔다.

## 다음 단계

- 2단계 (claudePet 저장소): 이름을 포실이펫으로 바꾸고, 키 입력 화면 · 펫 클릭 팝오버(오늘 할 일) · Rust 타이머 · 집중 상태 애니메이션 · 오프라인 기록 대기열(`clientId`)을 만든다.
- 3단계 (완료): 릴리스에 고정 이름 설치 파일(`PosiliPet-windows-setup.exe`, `PosiliPet-macos.dmg`)을 함께 올리고, 웹 다운로드 버튼이 기기에 맞는 파일을 직접 받게 했다 (`src/constants/posilyPet.js`). 릴리스는 초안으로 만들어지므로 GitHub 에서 Publish 해야 링크가 살아난다.
