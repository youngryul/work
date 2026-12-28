import SwiftUI

/// 웹에서 열 수 있는 네이티브 화면
enum NativeScreen: String {
    case notebooks
    case steps
    case dday
}

/// 기존 SwiftUI 화면을 닫기 버튼과 함께 전체 화면으로 보여준다
struct NativeScreenView: View {
    let screen: NativeScreen
    let onClose: () -> Void

    var body: some View {
        content
            .environmentObject(JellyBalanceStore.shared)
            .safeAreaInset(edge: .top, spacing: 0) {
                HStack {
                    Button(action: onClose) {
                        Label("닫기", systemImage: "chevron.left")
                    }
                    Spacer()
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(.bar)
                .overlay(alignment: .bottom) { Divider() }
            }
            .tint(.green)
    }

    @ViewBuilder
    private var content: some View {
        switch screen {
        case .notebooks: NotebookListView()
        case .steps:     StepCounterView()
        case .dday:      DDayManagerView()
        }
    }
}
