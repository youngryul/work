import SwiftUI

/// 앨범 추가: 여행 일정에서 가져오기 / 새로 만들기 (웹 TravelAlbumCreateModal과 동일)
struct TravelAlbumCreateView: View {
    /// 앨범으로 가져올 수 있는 여행 일정 (이미 앨범이 있는 일정은 제외해서 넘김)
    let availableTrips: [AbroadTrip]
    let onCreated: (TravelAlbum) -> Void

    private enum Mode: Hashable {
        case trip
        case new
    }

    @Environment(\.dismiss) private var dismiss
    @State private var mode: Mode
    @State private var selectedTripId: String?
    @State private var title = ""
    @State private var countryCode = TravelAlbumCountry.defaultCode
    @State private var startDate = Date()
    @State private var endDate = Date()
    @State private var isSaving = false
    @State private var errorMessage = ""

    init(availableTrips: [AbroadTrip], onCreated: @escaping (TravelAlbum) -> Void) {
        self.availableTrips = availableTrips
        self.onCreated = onCreated
        _mode = State(initialValue: availableTrips.isEmpty ? .new : .trip)
        _selectedTripId = State(initialValue: availableTrips.first?.id)
    }

    private var canSave: Bool {
        guard !isSaving else { return false }
        switch mode {
        case .trip:
            return selectedTripId != nil
        case .new:
            return !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("추가 방법", selection: $mode) {
                        Text("일정에서 가져오기").tag(Mode.trip)
                        Text("새로 만들기").tag(Mode.new)
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
                }

                switch mode {
                case .trip:
                    tripSection
                case .new:
                    newAlbumSections
                }

                if !errorMessage.isEmpty {
                    Section {
                        Text(errorMessage).foregroundColor(.red)
                    }
                }
            }
            .navigationTitle("앨범 추가")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("취소") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    if isSaving {
                        ProgressView()
                    } else {
                        Button("추가") {
                            Task { await save() }
                        }
                        .disabled(!canSave)
                    }
                }
            }
            .onChange(of: mode) { _, _ in errorMessage = "" }
        }
        .interactiveDismissDisabled(isSaving)
    }

    // MARK: - 일정에서 가져오기

    @ViewBuilder
    private var tripSection: some View {
        if availableTrips.isEmpty {
            Section {
                VStack(spacing: 6) {
                    Text("아직 앨범으로 가져올 여행 일정이 없어요.")
                    Text("새 앨범을 만들거나, 여행 일정에서 여행을 먼저 등록해 주세요.")
                        .font(.footnote)
                }
                .foregroundColor(.secondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 12)
            }
        } else {
            Section {
                ForEach(availableTrips) { trip in
                    Button {
                        selectedTripId = trip.id
                    } label: {
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(trip.countryName)
                                    .font(.caption.weight(.semibold))
                                    .foregroundColor(.pink)
                                Text(trip.title)
                                    .font(.body)
                                    .foregroundColor(.primary)
                                Text(tripPeriodLabel(trip))
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                            Spacer()
                            if selectedTripId == trip.id {
                                Image(systemName: "checkmark.circle.fill")
                                    .foregroundColor(.pink)
                                    .font(.title3)
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            } header: {
                Text("여행 일정")
            } footer: {
                Text("일정의 제목·국가·기간으로 앨범을 만들어요.")
            }
        }
    }

    private func tripPeriodLabel(_ trip: AbroadTrip) -> String {
        let start = TravelAlbum.localDateKey(from: trip.departureAt)
        let end = TravelAlbum.localDateKey(from: trip.returnAt)
        return "\(start) ~ \(end)"
    }

    // MARK: - 새로 만들기

    @ViewBuilder
    private var newAlbumSections: some View {
        Section("앨범 정보") {
            TextField("앨범 제목 (예: 오사카 dump)", text: $title)
            NavigationLink {
                TravelAlbumCountryPicker(selection: $countryCode)
            } label: {
                HStack {
                    Text("국가")
                    Spacer()
                    Text(TravelAlbumCountry.name(for: countryCode))
                        .foregroundColor(.secondary)
                }
            }
        }

        Section("여행 기간") {
            DatePicker("시작일", selection: $startDate, displayedComponents: .date)
            DatePicker("종료일", selection: $endDate, in: startDate..., displayedComponents: .date)
        }
        .onChange(of: startDate) { _, newValue in
            // 시작일을 종료일 뒤로 옮기면 종료일도 같이 맞춤
            if endDate < newValue { endDate = newValue }
        }
    }

    // MARK: - 저장

    private func save() async {
        isSaving = true
        defer { isSaving = false }
        errorMessage = ""

        do {
            let album: TravelAlbum
            switch mode {
            case .trip:
                guard let trip = availableTrips.first(where: { $0.id == selectedTripId }) else {
                    errorMessage = "가져올 여행 일정을 선택해주세요."
                    return
                }
                album = try await SupabaseService.shared.createTravelAlbumFromTrip(trip)
            case .new:
                album = try await SupabaseService.shared.createTravelAlbum(
                    title: title,
                    countryCode: countryCode,
                    startDate: Self.dateKey(startDate),
                    endDate: Self.dateKey(endDate)
                )
            }
            onCreated(album)
            dismiss()
        } catch {
            if !error.isCancellation { errorMessage = error.localizedDescription }
        }
    }

    private static func dateKey(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }
}

/// 앨범 국가 선택 (검색 가능)
private struct TravelAlbumCountryPicker: View {
    @Binding var selection: String

    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private var filtered: [TravelAbroadCountry] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if q.isEmpty { return TravelAlbumCountry.options }
        return TravelAlbumCountry.options.filter {
            $0.name.lowercased().contains(q) || $0.code.lowercased().contains(q)
        }
    }

    var body: some View {
        List(filtered) { country in
            Button {
                selection = country.code
                dismiss()
            } label: {
                HStack {
                    Text(country.name)
                        .foregroundColor(.primary)
                    Text(country.code)
                        .font(.caption)
                        .foregroundColor(.secondary)
                    Spacer()
                    if selection == country.code {
                        Image(systemName: "checkmark")
                            .foregroundColor(.pink)
                    }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "국가 검색")
        .navigationTitle("국가")
        .navigationBarTitleDisplayMode(.inline)
    }
}
