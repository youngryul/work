import SwiftUI
import PencilKit

/// 애플 펜슬(아이폰은 손가락)로 일기를 쓰는 전체 화면
/// - 저장하면 획 원본·이미지를 비공개 버킷에 올리고, 인식한 글자를 일기 글에 넣는다.
/// - 기존 앱의 일기 화면과 웹 일기 화면(PotatoNativePlugin)이 함께 쓴다.
struct DiaryHandwritingView: View {
    let date: String
    /// 작성 화면에 있는 글 (아직 저장하지 않은 글 포함)
    let currentContent: String
    /// 저장했으면 저장된 일기, 저장하지 않고 닫으면 nil
    var onClose: (DiaryItem?) -> Void

    /// 인식 결과가 없을 때 쓰는 일기 글 (content는 비울 수 없다)
    private static let fallbackContent = "손글씨 일기"
    /// 늘릴 수 있는 최대 쪽수 (배경 이미지 메모리 제한)
    private static let maxPageCount = 3
    /// notebooks 버킷에서 일기 필기를 모아 두는 폴더
    private static let storageFolder = "diary"
    private static let previewTextLength = 120

    @State private var diary: DiaryItem?
    @State private var drawing = PKDrawing()
    @State private var revision = 0
    @State private var pageCount = 1
    @State private var background: UIImage?
    /// 업로드 전에 앱이 꺼져도 필기가 남도록 기기에 두는 임시 저장 키
    @State private var draftKey = ""
    @State private var isReady = false
    @State private var isSaving = false
    @State private var hasChanges = false
    @State private var isDraftRestored = false
    @State private var recognizedText = ""
    @State private var showTextChoice = false
    @State private var showCloseConfirm = false
    @State private var errorMessage = ""

    private var pageSize: CGSize {
        CGSize(
            width: NotebookPageLayout.defaultSize.width,
            height: NotebookPageLayout.defaultSize.height * CGFloat(pageCount)
        )
    }

    private var canSave: Bool {
        // 이미 저장된 필기를 모두 지우고 저장하는 것도 허용한다
        isReady && !isSaving && hasChanges
            && (!drawing.strokes.isEmpty || diary?.handwritingDrawingPath != nil)
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            Divider()
            if isDraftRestored {
                Text("저장하지 못했던 필기를 불러왔어요.")
                    .font(.footnote)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
                    .background(Color.yellow.opacity(0.2))
            }
            ZStack {
                Color(uiColor: .systemGray5).ignoresSafeArea()
                if isReady {
                    canvas
                } else if errorMessage.isEmpty {
                    ProgressView()
                } else {
                    Button("다시 불러오기") { Task { await load() } }
                        .buttonStyle(.borderedProminent)
                }
                if isSaving {
                    // 저장하는 동안 더 쓰지 못하게 막는다
                    Color.black.opacity(0.15).ignoresSafeArea()
                    ProgressView("저장하고 있어요…")
                        .padding(20)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 12))
                }
            }
        }
        .tint(.green)
        .task { await load() }
        .alert("일기 글을 어떻게 할까요?", isPresented: $showTextChoice) {
            Button("인식한 글로 바꾸기") { Task { await commit(content: recognizedText) } }
            Button("지금 글 뒤에 붙이기") {
                Task { await commit(content: currentContent + "\n\n" + recognizedText) }
            }
            Button("지금 글 그대로 두기") { Task { await commit(content: currentContent) } }
            Button("취소", role: .cancel) {}
        } message: {
            Text("손글씨는 그대로 저장돼요.\n\n인식한 글: \(String(recognizedText.prefix(Self.previewTextLength)))")
        }
        .alert("저장하지 않고 닫을까요?", isPresented: $showCloseConfirm) {
            Button("저장하지 않고 닫기", role: .destructive) {
                NotebookFileCache.removePage(pageId: draftKey)
                onClose(nil)
            }
            Button("계속 쓰기", role: .cancel) {}
        }
        .alert("오류", isPresented: Binding(
            get: { !errorMessage.isEmpty && isReady },
            set: { if !$0 { errorMessage = "" } }
        )) {
            Button("확인", role: .cancel) {}
        } message: {
            Text(errorMessage)
        }
    }

    private var header: some View {
        HStack(spacing: 16) {
            Button {
                if hasChanges { showCloseConfirm = true } else { onClose(nil) }
            } label: {
                Label("닫기", systemImage: "chevron.left")
            }
            .disabled(isSaving)
            Spacer()
            Text(date).font(.headline)
            Spacer()
            Button {
                pageCount += 1
                updateBackground()
            } label: {
                Image(systemName: "rectangle.expand.vertical")
            }
            .accessibilityLabel("종이 늘리기")
            .disabled(!isReady || isSaving || pageCount >= Self.maxPageCount)
            Button("저장") { Task { await requestSave() } }
                .fontWeight(.semibold)
                .disabled(!canSave)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(.bar)
    }

    private var canvas: some View {
        NotebookCanvasView(
            pageId: "diary-\(date)",
            revision: revision,
            pageSize: pageSize,
            background: background,
            drawing: drawing,
            photos: [],
            photoImages: [:],
            isPhotoEditing: false,
            isToolPickerHidden: isSaving || showTextChoice || showCloseConfirm || !errorMessage.isEmpty,
            onDrawingChanged: { newDrawing in
                drawing = newDrawing
                hasChanges = true
                NotebookFileCache.saveDrawing(newDrawing.dataRepresentation(), pageId: draftKey)
                NotebookFileCache.markDirty(pageId: draftKey)
            },
            onPhotosChanged: { _ in },
            onDeletePhoto: { _ in }
        )
        .ignoresSafeArea(edges: .bottom)
    }

    // MARK: - 불러오기

    /// 저장된 필기를 불러온다. 실패하면 빈 종이로 덮어쓰지 않도록 쓰기를 열지 않는다.
    @MainActor
    private func load() async {
        guard !isReady else { return }
        errorMessage = ""
        do {
            let service = SupabaseService.shared
            let userId = await service.authInfo().userId
            draftKey = "diary-\(userId)-\(date)"
            diary = try await service.fetchDiary(date: date)

            if NotebookFileCache.isDirty(pageId: draftKey),
               let data = NotebookFileCache.loadDrawing(pageId: draftKey),
               let draft = try? PKDrawing(data: data) {
                drawing = draft
                hasChanges = true
                isDraftRestored = true
            } else if let path = diary?.handwritingDrawingPath {
                drawing = try PKDrawing(data: await service.downloadNotebookFile(path: path))
            }
            pageCount = Self.pageCount(for: drawing)
            updateBackground()
            revision += 1
            isReady = true
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private static func pageCount(for drawing: PKDrawing) -> Int {
        // 빈 필기의 bounds는 무한대라 계산에 쓰면 안 된다
        guard !drawing.strokes.isEmpty else { return 1 }
        let pages = (drawing.bounds.maxY / NotebookPageLayout.defaultSize.height).rounded(.up)
        return Int(min(max(pages, 1), CGFloat(maxPageCount)))
    }

    private func updateBackground() {
        background = NotebookRenderer.backgroundImage(paper: .lined, size: pageSize, pdfPage: nil)
    }

    // MARK: - 저장

    /// 글자를 인식하고, 이미 쓴 글이 있으면 어떻게 할지 물어본다
    @MainActor
    private func requestSave() async {
        let typed = currentContent.trimmingCharacters(in: .whitespacesAndNewlines)
        let hasTypedText = !typed.isEmpty && typed != Self.fallbackContent

        guard !drawing.strokes.isEmpty else {
            await commit(content: typed.isEmpty ? (diary?.content ?? "") : currentContent)
            return
        }

        isSaving = true
        recognizedText = await HandwritingRecognizer.recognizeLines(drawing).joined(separator: "\n")
        isSaving = false

        if !hasTypedText {
            await commit(content: recognizedText.isEmpty ? Self.fallbackContent : recognizedText)
        } else if recognizedText.isEmpty || recognizedText == typed {
            await commit(content: currentContent)
        } else {
            showTextChoice = true
        }
    }

    @MainActor
    private func commit(content: String) async {
        isSaving = true
        defer { isSaving = false }
        let service = SupabaseService.shared
        do {
            var drawingPath: String?
            var previewPath: String?
            if !drawing.strokes.isEmpty, let background {
                let render = NotebookRenderContent(
                    size: pageSize, background: background, photos: [], drawing: drawing
                )
                guard let preview = NotebookRenderer.previewJPEG(render) else {
                    throw NSError(domain: "DiaryHandwriting", code: -1,
                                  userInfo: [NSLocalizedDescriptionKey: "손글씨 이미지를 만들지 못했어요."])
                }
                // 매번 새 이름으로 올려, 저장이 중간에 실패해도 이전 필기가 깨지지 않게 한다
                let name = "\(date)-\(UUID().uuidString.lowercased())"
                let newDrawingPath = await service.notebookStoragePath(
                    notebookId: Self.storageFolder, fileName: "\(name).drawing"
                )
                let newPreviewPath = await service.notebookStoragePath(
                    notebookId: Self.storageFolder, fileName: "\(name).jpg"
                )
                try await service.uploadNotebookFile(
                    drawing.dataRepresentation(), path: newDrawingPath, contentType: "application/octet-stream"
                )
                try await service.uploadNotebookFile(preview, path: newPreviewPath, contentType: "image/jpeg")
                drawingPath = newDrawingPath
                previewPath = newPreviewPath
            }

            let saved = try await service.saveDiaryHandwriting(
                date: date, content: content, drawingPath: drawingPath, previewPath: previewPath
            )
            NotebookFileCache.removePage(pageId: draftKey)
            let oldPaths = [diary?.handwritingDrawingPath, diary?.handwritingPreviewPath].compactMap { $0 }
            try? await service.deleteNotebookFiles(oldPaths)
            onClose(saved)
        } catch {
            errorMessage = "저장하지 못했어요. 필기는 이 기기에 남아 있어요.\n\(error.localizedDescription)"
        }
    }
}

/// 저장된 손글씨 일기 이미지
struct DiaryHandwritingPreview: View {
    let path: String

    @State private var image: UIImage?
    @State private var isFailed = false

    var body: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().scaledToFit()
            } else if isFailed {
                Text("손글씨를 불러오지 못했어요.")
                    .font(.system(size: 13))
                    .foregroundStyle(SketchbookStyle.muted)
                    .padding(12)
            } else {
                ProgressView().padding(12)
            }
        }
        .frame(maxWidth: .infinity)
        .background(Color.white)
        .overlay(RoundedRectangle(cornerRadius: 4).stroke(SketchbookStyle.ink, lineWidth: 2))
        .accessibilityLabel("손글씨 일기")
        .task(id: path) {
            image = nil
            isFailed = false
            do {
                // 저장할 때마다 경로가 바뀌므로 버전은 고정해도 된다
                image = UIImage(data: try await NotebookFileCache.data(path: path, version: "1"))
                isFailed = image == nil
            } catch {
                isFailed = !error.isCancellation
            }
        }
    }
}
