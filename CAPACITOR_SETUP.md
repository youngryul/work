# 포실이 모바일 앱 (Capacitor)

웹 화면은 하나로 쓰고, 기기 기능만 네이티브로 둔다.

| 대상 | 방식 | 상태 |
|---|---|---|
| 안드로이드 | `android/` (Capacitor) | 프로젝트 생성, 실기기 확인 전 |
| iOS | 기존 `potato-buddy/` Swift 앱 | 전환 전 (아래 순서대로) |
| iOS 위젯·워치·필기 | Swift 유지 | 유지 |

기존 Kotlin 앱(`potato-buddy/PotatoBuddyAndroid`)은 아래 확인 목록을 통과할 때까지 지우지 않는다.

## 처음 한 번 할 설정

1. **Supabase** → Authentication → URL Configuration → Redirect URLs에 추가
   - `com.youngryul.potatobuddy://auth/callback`
   - `com.youngryul.potatobuddy://auth/recovery`
2. **Kakao Developers** → 앱 → 플랫폼 → Web 사이트 도메인에 `https://localhost` 추가 (국내 여행 지도)
3. **Vercel 배포**: `api/`의 앱 허용 설정은 배포된 뒤에 적용된다. 배포 전에는 앱에서 환율·주식·책 검색이 실패한다.
4. **Android Studio** 설치 (JDK 21, Android SDK 37)

## 실행

```bash
npm run app:android   # 빌드 → 복사 → Android Studio 열기
```

앱은 화면을 안에 담고 있어서, 웹을 배포해도 앱은 새 버전을 올려야 바뀐다.
DB를 바꿀 때는 이전 버전 앱도 동작하게 한다.

이미 설치된 Kotlin 앱과 앱 ID가 같다. 서명이 다르면 설치가 거부되므로 기존 앱을 먼저 지운다.

## 안드로이드 실기기 확인 목록

- [ ] 이메일 로그인, Google 로그인 후 앱 복귀, 비밀번호 재설정 링크
- [ ] 오늘 할 일 추가·완료·삭제, 손잡이로 순서와 시간대 변경
- [ ] 백로그 추가·오늘로 이동
- [ ] 일기 작성, 사진 첨부, 이미지 공유
- [ ] 일정 추가·수정
- [ ] 환율·주식·책 검색 (Vercel 배포 후)
- [ ] 휴대폰 알림 (설정 → 휴대폰 알림)
- [ ] 뒤로 가기: 메뉴 닫기 → 오늘 화면 → 앱 내리기
- [ ] 상태바·노치·키보드가 화면을 가리지 않는지

## iOS 전환 순서 (Mac, Xcode 27 이상, iOS 16 이상)

번들 ID `com.youngryul.potatobuddy.ios`를 유지해야 기존 앱의 업데이트로 올라간다.

1. **껍데기 만들기**: `@capacitor/ios` 설치 후 `npx cap add ios`. 번들 ID를 위 값으로 바꾸고, `CFBundleURLSchemes`에 `com.youngryul.potatobuddy`를 추가한다. 기존 `potatobuddy`는 위젯이 쓰는지 확인하고 유지한다.
2. **타깃 옮기기**: `ScheduleWidget`, `PotatoBuddyWatch`, `PotatoBuddyWatchWidget`, `Shared`를 새 프로젝트에 연결한다. App Group `group.com.youngryul.potatobuddy.ios`는 그대로 쓴다.
3. **로그인 세션 플러그인 (가장 먼저 검증)**
   - 토큰 갱신은 웹(supabase-js)만 한다. Swift `AuthService.refreshSession()`은 새 앱에서 호출하지 않는다. 양쪽이 갱신하면 먼저 쓴 refresh token이 무효가 되어 로그아웃될 수 있다.
   - 웹의 `onAuthStateChange`에서 access token만 네이티브로 넘기고, 네이티브가 `PhoneWatchConnector`로 워치에 전달한다.
   - 워치는 앱이 꺼진 상태에서도 새 토큰을 요청한다. WebView가 없을 때 누가 갱신할지 이 단계에서 정한다.
   - 기존 앱 사용자의 세션(`pb_refreshToken`)은 첫 실행 때 한 번 웹으로 넘기고 지운다.
4. **기기 기능 플러그인**: 위젯 갱신, 걸음 수, 타이머 실시간 현황
5. **iPad 필기**: 필기 노트 메뉴에서 기존 PencilKit 화면(`NotebookListView`)을 전체 화면으로 연다.
6. **iPad 화면**: 지금처럼 iPhone·iPad 공용 앱(`TARGETED_DEVICE_FAMILY = "1,2"`)으로 유지한다. 768px 이상에서는 웹의 사이드바 화면이 나온다. 가로·세로 회전, 화면 분할, Pencil 필기 저장을 확인한다.
7. **비교 확인**: 새 앱에서 위 기능이 모두 되면 옮긴 SwiftUI 화면을 지운다. 그 전에는 기존 앱을 계속 배포한다.

## 스토어 주의점

- 젤리·AI 토큰 무통장 충전과 애드센스는 앱에서 숨긴다 (`isNativeApp()`).
- iOS는 웹을 감싸기만 한 앱으로 보이면 거절될 수 있어 위젯·워치·필기를 함께 제출한다.
