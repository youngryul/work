# 포실이 모바일 앱 (Capacitor)

웹 화면은 하나로 쓰고, 기기 기능만 네이티브로 둔다.

| 대상 | 방식 | 상태 |
|---|---|---|
| 안드로이드 | `android/` (Capacitor) | 프로젝트 생성, 실기기 확인 전 |
| iOS | `ios/` (Capacitor + 기존 Swift 코드) | 코드 작성, Mac 빌드 전 |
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

## iOS (Mac, Xcode 27 이상, iOS 17 이상)

### 실행

```bash
brew install xcodegen   # 처음 한 번
npm install
npm run app:ios         # 빌드 → 복사 → Xcode 프로젝트 생성 → Xcode 열기
```

- Xcode 프로젝트는 `ios/App/project.yml`로 만든다. Xcode에서 바꾼 설정은 다음 실행 때 사라지므로 이 파일을 고친다.
- 위젯·워치·필기 코드는 `potato-buddy/`의 파일을 그대로 참조한다. 한 곳을 고치면 기존 앱과 새 앱에 모두 적용된다.
- 번들 ID `com.youngryul.potatobuddy.ios`는 기존 앱과 같다. 기존 앱의 업데이트로 설치된다.
- 버전을 올릴 때는 `ios/App/project.yml`과 위젯·워치의 Info.plist(`potato-buddy/project.yml`)를 같은 값으로 바꾼다.
- `cap update ios`는 Windows에서 링크 권한 때문에 실패한다. Mac에서 실행한다.

### 로그인 세션

토큰 갱신은 Swift `AuthService` 한 곳에서만 한다. refresh token은 한 번 쓰면 바뀌고, 워치는 웹 화면이 없는 백그라운드에서도 새 토큰을 요청하기 때문이다.

- 웹의 갱신 요청은 `fetchWithNativeRefresh`가 가로채 Swift로 보낸다.
- 웹에서 로그인·로그아웃하면 `syncSessionToNative`가 Swift에 알리고, 워치에도 전달된다.
- 기존 앱의 로그인은 첫 실행 때 웹이 이어받는다.

### 실기기 확인 목록 (위에서부터)

- [ ] 빌드 성공
- [ ] 기존 앱이 로그인된 상태에서 업데이트 → 로그인 유지
- [ ] 앱을 완전히 끄고 1시간 넘게 지난 뒤 워치에서 할 일 열기 → 이어서 아이폰 앱을 열어도 로그인 유지
- [ ] 로그아웃하면 워치와 위젯도 비워지는지
- [ ] 이메일·Google 로그인, 비밀번호 재설정 링크
- [ ] 웹 화면에서 일정을 바꾸고 앱을 나가면 위젯에 반영
- [ ] 위젯을 누르면 일정, 잠금화면·제어 센터 버튼을 누르면 백로그 입력칸
- [ ] 걸음(젤리 받기), 디데이, 필기 노트 열고 닫기
- [ ] 타이머 시작·일시정지·초기화가 잠금화면에 보이는지
- [ ] iPad: 가로·세로 회전, 화면 분할, Pencil 필기 저장
- [ ] 일기 → 손글씨로 쓰기: 저장 후 글자 인식 결과와 이미지 표시, 다시 열어 이어 쓰기, 종이 늘리기 (`supabase-diaries-handwriting.sql` 적용 후)
- [ ] 국내 여행 지도: 카카오에 `capacitor://localhost`를 등록할 수 있는지 확인
- [ ] 설정 → 휴대폰 알림을 다시 켜기 (기존 앱에서 예약한 알림은 첫 실행 때 지워진다)

모두 통과하면 `project.yml`에서 안 쓰는 SwiftUI 화면을 뺀다. 그 전에는 기존 앱을 계속 배포한다.

## 스토어 주의점

- 젤리·AI 토큰 무통장 충전과 애드센스는 앱에서 숨긴다 (`isNativeApp()`).
- iOS는 웹을 감싸기만 한 앱으로 보이면 거절될 수 있어 위젯·워치·필기를 함께 제출한다.
- 회원 탈퇴는 설정 → 계정에 있다 (App Store 5.1.1). `supabase-delete-account.sql`이 적용돼 있어야 한다.
- iOS에서 Google 로그인을 제공하면 App Store 4.8에 따라 Apple 로그인 같은 대안이 필요할 수 있다. 제출 전에 정한다.
