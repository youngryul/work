import Foundation

@MainActor
final class AuthService: ObservableObject {
    static let shared = AuthService()

    @Published var isLoggedIn: Bool = false
    @Published var userId: String = ""
    @Published var accessToken: String = ""

    private let defaults = UserDefaults.standard
    private let tokenKey        = "pb_accessToken"
    private let refreshTokenKey = "pb_refreshToken"
    private let userIdKey       = "pb_userId"
    /// 마지막 갱신 응답 원문 (통합 앱의 웹 화면에 그대로 돌려준다)
    private let refreshResponseKey = "pb_refreshResponse"
    /// 이미 새 토큰으로 바뀐 refresh token 목록 (웹이 뒤늦게 옛 토큰을 보내도 알아보기 위함)
    private let supersededTokensKey = "pb_supersededRefreshTokens"
    private let maxSupersededTokens = 500
    /// 만료가 이보다 가까우면 저장된 응답을 다시 쓰지 않는다 (supabase-js 갱신 여유 90초보다 길게)
    private let reusableSessionMargin: TimeInterval = 120

    /// 진행 중인 갱신. 같은 토큰으로 두 번 갱신하지 않도록 함께 기다린다.
    private var refreshTask: Task<RefreshOutcome, Error>?
    private var refreshingToken: String?

    private init() {
        if let token = defaults.string(forKey: tokenKey),
           let uid   = defaults.string(forKey: userIdKey),
           !token.isEmpty, !uid.isEmpty {
            self.accessToken = token
            self.userId      = uid
            self.isLoggedIn  = true
        }
    }

    // MARK: - 토큰 갱신

    /// 갱신 응답 (웹에는 원문 그대로 전달)
    struct RefreshOutcome {
        let status: Int
        let body: Data
    }

    func refreshSession() async throws {
        let outcome = try await performRefresh()
        guard outcome.status == 200 else { throw AuthError.invalidCredentials }
    }

    private func performRefresh() async throws -> RefreshOutcome {
        guard let refreshToken = defaults.string(forKey: refreshTokenKey), !refreshToken.isEmpty else {
            signOut()
            throw AuthError.invalidCredentials
        }
        if let refreshTask, refreshingToken == refreshToken {
            return try await refreshTask.value
        }

        let task = Task { try await self.requestRefresh(refreshToken) }
        refreshTask = task
        refreshingToken = refreshToken
        defer {
            if refreshingToken == refreshToken {
                refreshTask = nil
                refreshingToken = nil
            }
        }
        return try await task.value
    }

    private func requestRefresh(_ refreshToken: String) async throws -> RefreshOutcome {
        let url = URL(string: "\(Config.supabaseURL)/auth/v1/token?grant_type=refresh_token")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.addValue(Config.anonKey, forHTTPHeaderField: "apikey")
        request.addValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["refresh_token": refreshToken])

        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw AuthError.invalidCredentials }

        // 기다리는 동안 로그아웃하거나 다른 계정으로 로그인했으면 이 결과는 버린다
        guard defaults.string(forKey: refreshTokenKey) == refreshToken else { throw CancellationError() }

        guard http.statusCode == 200 else {
            // 서버 일시 오류(5xx)·요청 제한(429)으로는 로그아웃하지 않는다
            if [400, 401, 403].contains(http.statusCode) { signOut() }
            return RefreshOutcome(status: http.statusCode, body: data)
        }

        let decoded = try JSONDecoder().decode(AuthResponse.self, from: data)
        self.accessToken = decoded.accessToken
        self.userId      = decoded.user.id
        self.isLoggedIn  = true

        defaults.set(decoded.accessToken, forKey: tokenKey)
        defaults.set(decoded.user.id, forKey: userIdKey)
        defaults.set(data, forKey: refreshResponseKey)
        if let newToken = decoded.refreshToken, newToken != refreshToken {
            let superseded = supersededTokens + [refreshToken]
            defaults.set(Array(superseded.suffix(maxSupersededTokens)), forKey: supersededTokensKey)
            defaults.set(newToken, forKey: refreshTokenKey)
        }
        NotificationCenter.default.post(name: .authSessionUpdated, object: nil)
        return RefreshOutcome(status: 200, body: data)
    }

    // MARK: - 통합 앱(Capacitor)의 웹 화면과 세션 공유
    //
    // refresh token은 한 번 쓰면 바뀌므로 갱신은 이 클래스만 한다.
    // 웹(supabase-js)의 갱신 요청도 여기로 들어온다. 워치 요청은 웹 화면이 없는 백그라운드에서도 오기 때문이다.

    private var supersededTokens: [String] {
        defaults.stringArray(forKey: supersededTokensKey) ?? []
    }

    /// 웹 저장소에 세션이 없을 때 넘겨줄 세션 (기존 앱에서 업데이트한 첫 실행)
    var storedSession: (accessToken: String, refreshToken: String)? {
        guard isLoggedIn,
              let refreshToken = defaults.string(forKey: refreshTokenKey), !refreshToken.isEmpty
        else { return nil }
        return (accessToken, refreshToken)
    }

    /// 웹에서 로그인한 세션을 받는다
    func adoptWebSession(accessToken: String, refreshToken: String, userId: String) {
        let stored = defaults.string(forKey: refreshTokenKey)
        if stored == refreshToken && isLoggedIn { return }
        // 웹이 갱신 전 토큰을 들고 있는 경우: 더 새로운 네이티브 세션을 덮어쓰지 않는다
        if stored != nil && supersededTokens.contains(refreshToken) { return }

        replaceRefreshToken(refreshToken)
        self.accessToken = accessToken
        self.userId      = userId
        self.isLoggedIn  = true
        defaults.set(accessToken, forKey: tokenKey)
        defaults.set(userId, forKey: userIdKey)
        NotificationCenter.default.post(name: .authSessionUpdated, object: nil)
    }

    /// 웹(supabase-js)의 갱신 요청을 대신 처리한다
    func refreshForWeb(refreshToken webToken: String) async throws -> RefreshOutcome {
        let stored = defaults.string(forKey: refreshTokenKey)
        if stored != nil && supersededTokens.contains(webToken) {
            // 워치·위젯 때문에 이미 갱신했으면 그 결과를 돌려준다
            if let body = reusableRefreshResponse() {
                return RefreshOutcome(status: 200, body: body)
            }
        } else if webToken != stored {
            replaceRefreshToken(webToken)
        }
        return try await performRefresh()
    }

    private func replaceRefreshToken(_ refreshToken: String) {
        defaults.set(refreshToken, forKey: refreshTokenKey)
        defaults.removeObject(forKey: refreshResponseKey)
        defaults.removeObject(forKey: supersededTokensKey)
    }

    private func reusableRefreshResponse() -> Data? {
        guard let body = defaults.data(forKey: refreshResponseKey),
              let json = try? JSONSerialization.jsonObject(with: body) as? [String: Any],
              let expiresAt = json["expires_at"] as? Double,
              expiresAt - Date().timeIntervalSince1970 > reusableSessionMargin
        else { return nil }
        return body
    }

    // MARK: - 회원가입

    func signUp(email: String, password: String) async throws {
        let url = URL(string: "\(Config.supabaseURL)/auth/v1/signup")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.addValue(Config.anonKey, forHTTPHeaderField: "apikey")
        request.addValue("application/json", forHTTPHeaderField: "Content-Type")

        let body: [String: Any] = [
            "email": email,
            "password": password,
            "options": ["emailRedirectTo": Config.websiteURL.absoluteString]
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await URLSession.shared.data(for: request)

        guard let http = response as? HTTPURLResponse else {
            throw AuthError.signUpFailed
        }

        // 에러 응답 처리
        if http.statusCode != 200 {
            if let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let msg = (json["msg"] as? String) ?? (json["message"] as? String) ?? (json["error_description"] as? String) {
                throw AuthError.custom(msg)
            }
            throw AuthError.signUpFailed
        }

        // 이메일 인증이 필요하므로 로그인 시도하지 않음
        // needsEmailConfirmation 에러를 throw해서 UI에서 안내 메시지 표시
        throw AuthError.needsEmailConfirmation
    }

    // MARK: - 로그인

    func signIn(email: String, password: String) async throws {
        let url = URL(string: "\(Config.supabaseURL)/auth/v1/token?grant_type=password")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.addValue(Config.anonKey, forHTTPHeaderField: "apikey")
        request.addValue("application/json", forHTTPHeaderField: "Content-Type")

        let body = ["email": email, "password": password]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await URLSession.shared.data(for: request)

        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            throw AuthError.invalidCredentials
        }

        let decoded = try JSONDecoder().decode(AuthResponse.self, from: data)

        self.accessToken = decoded.accessToken
        self.userId      = decoded.user.id
        self.isLoggedIn  = true

        defaults.set(decoded.accessToken, forKey: tokenKey)
        defaults.set(decoded.user.id, forKey: userIdKey)
        if let rt = decoded.refreshToken {
            replaceRefreshToken(rt)
        }
        NotificationCenter.default.post(name: .authSessionUpdated, object: nil)
    }

    // MARK: - 외부 세션 저장 (웹 로그인 콜백)

    func saveSession(accessToken: String, userId: String) {
        self.accessToken = accessToken
        self.userId      = userId
        self.isLoggedIn  = true
        defaults.set(accessToken, forKey: tokenKey)
        defaults.set(userId, forKey: userIdKey)
        NotificationCenter.default.post(name: .authSessionUpdated, object: nil)
    }

    // MARK: - 로그아웃

    func signOut() {
        accessToken = ""
        userId      = ""
        isLoggedIn  = false
        defaults.removeObject(forKey: tokenKey)
        defaults.removeObject(forKey: refreshTokenKey)
        defaults.removeObject(forKey: refreshResponseKey)
        defaults.removeObject(forKey: supersededTokensKey)
        defaults.removeObject(forKey: userIdKey)
        NotificationCenter.default.post(name: .authSessionUpdated, object: nil)
    }
}

// MARK: - 에러

enum AuthError: LocalizedError {
    case invalidCredentials
    case signUpFailed
    case needsEmailConfirmation
    case custom(String)
    var errorDescription: String? {
        switch self {
        case .invalidCredentials:     return "이메일 또는 비밀번호가 올바르지 않습니다."
        case .signUpFailed:           return "회원가입에 실패했습니다."
        case .needsEmailConfirmation: return "needsEmailConfirmation"
        case .custom(let msg):        return msg
        }
    }
}

// MARK: - 응답 모델

private struct AuthResponse: Decodable {
    let accessToken: String
    let refreshToken: String?
    let user: AuthUser
    enum CodingKeys: String, CodingKey {
        case accessToken  = "access_token"
        case refreshToken = "refresh_token"
        case user
    }
}

private struct AuthUser: Decodable {
    let id: String
}
