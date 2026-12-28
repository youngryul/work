import UIKit
import Capacitor
import UserNotifications

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // 워치 요청으로 백그라운드에서 켜질 때도 응답할 수 있도록 실행 직후 연결한다 (이때 웹 화면은 없다)
        PhoneWatchConnector.shared.activate()
        removeLegacyNotifications()
        return true
    }

    /// 기존 SwiftUI 앱이 예약한 알림을 지운다. 새 앱의 알림(LocalNotifications)과 겹쳐 두 번 울리지 않게 한다.
    private func removeLegacyNotifications() {
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { requests in
            let legacyIds = requests.map(\.identifier).filter { $0.hasPrefix("potato-") }
            center.removePendingNotificationRequests(withIdentifiers: legacyIds)
        }
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}
