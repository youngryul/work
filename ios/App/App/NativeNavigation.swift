import Foundation

/// 위젯·제어 센터 버튼에서 온 "화면 열기" 요청을 웹 화면에 전달한다.
/// 앱이 막 켜져 플러그인이 아직 없으면 보관했다가 넘긴다.
@MainActor
final class NativeNavigation {
    static let shared = NativeNavigation()
    static let widgetScheme = "potatobuddy"

    struct Request {
        /// 웹 메뉴 id (src/constants/navigationMenu.js)
        let view: String
        let shouldAdd: Bool
    }

    private var pending: Request?
    private var handler: ((Request) -> Void)?

    private init() {}

    func connect(_ handler: @escaping (Request) -> Void) {
        self.handler = handler
        if let pending {
            self.pending = nil
            handler(pending)
        }
    }

    func open(_ url: URL) {
        switch url.host {
        case "schedule": send(Request(view: "schedule-calendar", shouldAdd: false))
        case "backlog":  send(Request(view: "backlog", shouldAdd: url.path == "/add"))
        default: break
        }
    }

    /// 잠금화면·제어 센터의 "백로그 추가" 버튼을 눌렀는지 확인한다
    func consumeQuickAdd() {
        guard QuickAddBacklogRequest.consume() else { return }
        send(Request(view: "backlog", shouldAdd: true))
    }

    private func send(_ request: Request) {
        if let handler {
            handler(request)
        } else {
            pending = request
        }
    }
}
