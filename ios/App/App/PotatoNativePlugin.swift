import ActivityKit
import Capacitor
import SwiftUI
import UIKit

/// 웹 화면(src/services/iosNativeService.js)이 쓰는 iOS 기능
@objc(PotatoNativePlugin)
public class PotatoNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PotatoNativePlugin"
    public let jsName = "PotatoNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "refreshSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openScreen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openDiaryHandwriting", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncStudyTimer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "endStudyTimer", returnType: CAPPluginReturnPromise),
    ]

    private var observers: [NSObjectProtocol] = []

    override public func load() {
        observe(UIApplication.didBecomeActiveNotification) { [weak self] in self?.handleActive() }
        observe(UIApplication.didEnterBackgroundNotification) { [weak self] in self?.handleBackground() }
        observe(QuickAddBacklogRequest.notification) { NativeNavigation.shared.consumeQuickAdd() }

        Task { @MainActor in
            NativeNavigation.shared.connect { [weak self] request in
                self?.notifyListeners(
                    "navigate",
                    data: ["view": request.view, "add": request.shouldAdd],
                    retainUntilConsumed: true
                )
            }
            // 타이머 도중 앱이 종료됐으면 잠금화면에 남은 실시간 현황을 정리한다
            for activity in Activity<StudyTimerLiveActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
    }

    deinit {
        observers.forEach { NotificationCenter.default.removeObserver($0) }
    }

    private func observe(_ name: Notification.Name, _ handler: @escaping @MainActor () -> Void) {
        observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { handler() }
        })
    }

    // MARK: - 위젯

    @MainActor
    private func handleActive() {
        NativeNavigation.shared.consumeQuickAdd()
        guard AuthService.shared.isLoggedIn else { return }
        Task {
            await ScheduleWidgetService.refreshTodayWidget()
            await WeatherWidgetService.shared.refreshWeatherWidget()
        }
    }

    /// 앱을 나갈 때 위젯을 갱신해, 웹 화면에서 바꾼 일정이 바로 보이게 한다
    @MainActor
    private func handleBackground() {
        guard AuthService.shared.isLoggedIn else { return }
        let application = UIApplication.shared
        var taskId = UIBackgroundTaskIdentifier.invalid
        let finish: @MainActor () -> Void = {
            guard taskId != .invalid else { return }
            application.endBackgroundTask(taskId)
            taskId = .invalid
        }
        taskId = application.beginBackgroundTask(expirationHandler: finish)
        Task { @MainActor in
            await ScheduleWidgetService.refreshTodayWidget()
            finish()
        }
    }

    // MARK: - 로그인 세션

    @objc func getSession(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let session = AuthService.shared.storedSession else {
                call.resolve([:])
                return
            }
            call.resolve(["accessToken": session.accessToken, "refreshToken": session.refreshToken])
        }
    }

    @objc func setSession(_ call: CAPPluginCall) {
        guard let accessToken = call.getString("accessToken"),
              let refreshToken = call.getString("refreshToken"),
              let userId = call.getString("userId") else {
            call.reject("세션 정보가 없습니다.")
            return
        }
        Task { @MainActor in
            let wasLoggedIn = AuthService.shared.isLoggedIn
            AuthService.shared.adoptWebSession(
                accessToken: accessToken, refreshToken: refreshToken, userId: userId
            )
            call.resolve()
            if !wasLoggedIn { self.handleActive() }
        }
    }

    @objc func clearSession(_ call: CAPPluginCall) {
        Task { @MainActor in
            AuthService.shared.signOut()
            // 로그아웃 상태에서는 위젯에 남은 일정을 지운다
            await ScheduleWidgetService.refreshTodayWidget()
            call.resolve()
        }
    }

    @objc func refreshSession(_ call: CAPPluginCall) {
        guard let refreshToken = call.getString("refreshToken"), !refreshToken.isEmpty else {
            call.reject("refresh token이 없습니다.")
            return
        }
        Task { @MainActor in
            do {
                let outcome = try await AuthService.shared.refreshForWeb(refreshToken: refreshToken)
                call.resolve([
                    "status": outcome.status,
                    "body": String(data: outcome.body, encoding: .utf8) ?? "",
                ])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    // MARK: - 네이티브 화면

    /// 화면을 닫은 뒤에 응답해서, 웹이 그때 목록을 다시 불러올 수 있게 한다
    @objc func openScreen(_ call: CAPPluginCall) {
        guard let screen = NativeScreen(rawValue: call.getString("screen") ?? "") else {
            call.reject("없는 화면입니다.")
            return
        }
        Task { @MainActor in
            self.presentFullScreen(call) { close in
                NativeScreenView(screen: screen) { close([:]) }
            }
        }
    }

    /// 손글씨 일기 화면. 저장은 네이티브가 끝내고, 웹에는 저장 여부와 일기 글만 알려준다
    @objc func openDiaryHandwriting(_ call: CAPPluginCall) {
        guard let date = call.getString("date"), !date.isEmpty else {
            call.reject("일기 날짜가 없습니다.")
            return
        }
        let content = call.getString("content") ?? ""
        Task { @MainActor in
            self.presentFullScreen(call) { close in
                DiaryHandwritingView(date: date, currentContent: content) { saved in
                    if let saved {
                        close(["saved": true, "content": saved.content])
                    } else {
                        close(["saved": false])
                    }
                }
            }
        }
    }

    /// SwiftUI 화면을 전체 화면으로 띄우고, close를 부르면 닫은 뒤 웹에 응답한다
    @MainActor
    private func presentFullScreen<Content: View>(
        _ call: CAPPluginCall,
        content: (_ close: @escaping ([String: Any]) -> Void) -> Content
    ) {
        guard AuthService.shared.isLoggedIn else {
            call.reject("로그인이 필요합니다.")
            return
        }
        guard let host = bridge?.viewController, host.presentedViewController == nil else {
            call.reject("이미 다른 화면이 열려 있습니다.")
            return
        }
        let rootView = content { [weak host] result in
            host?.dismiss(animated: true) { call.resolve(result) }
        }
        let controller = UIHostingController(rootView: rootView)
        controller.modalPresentationStyle = .fullScreen
        host.present(controller, animated: true)
    }

    // MARK: - 타이머 실시간 현황

    @objc func syncStudyTimer(_ call: CAPPluginCall) {
        let isRunning = call.getBool("isRunning") ?? false
        let elapsedSeconds = call.getInt("elapsedSeconds") ?? 0
        let category = StudyTimerCategory(rawValue: call.getString("category") ?? "") ?? .study
        Task { @MainActor in
            StudyTimerLiveActivityManager.shared.sync(
                state: isRunning ? .running : .paused,
                elapsedSeconds: elapsedSeconds,
                startedAt: isRunning ? Date().addingTimeInterval(-Double(elapsedSeconds)) : nil,
                category: category
            )
            call.resolve()
        }
    }

    @objc func endStudyTimer(_ call: CAPPluginCall) {
        Task { @MainActor in
            StudyTimerLiveActivityManager.shared.end()
            call.resolve()
        }
    }
}
