import SwiftUI

struct WakeComparisonLink: View {
    @Environment(WakeStore.self) private var store

    var body: some View {
        NavigationLink {
            WakeComparisonView()
        } label: {
            HStack(spacing: 15) {
                Image(systemName: "arrow.triangle.branch")
                    .font(.title2.weight(.semibold))
                    .frame(width: 48, height: 48)
                    .background(.white.opacity(0.7), in: Circle())
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 5) {
                    Text("Wake-up comparison").font(Dawn.title(21))
                    if let active = store.saved.comparisons.first(where: \.isActive) {
                        Text("\(active.logged) of \(WakeComparison.target) mornings logged")
                    } else {
                        Text("Try two routes with the same alarm.")
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right").font(.caption.bold()).accessibilityHidden(true)
            }
            .font(.subheadline)
            .foregroundStyle(Dawn.ink)
            .dawnCard(Dawn.lavender)
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("wake-comparison")
    }
}

struct WakeComparisonView: View {
    @Environment(WakeStore.self) private var store
    @State private var alarmID: UUID?
    @State private var otherIndex = 0

    private var active: WakeComparison? { store.saved.comparisons.first(where: \.isActive) }
    private var alarm: WakeAlarm? {
        store.comparisonAlarms.first { $0.id == alarmID } ?? store.comparisonAlarms.first
    }
    private var otherRoutes: [WakeRoute] {
        let routes = WakeRoute.starters + store.presets.map { WakeRoute(name: $0.name, steps: $0.steps) }
        guard let alarm else { return routes }
        return routes.filter { !$0.steps.isEmpty && WakeRoute(name: "Current route", steps: alarm.steps).differs(from: $0) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Wake-up comparison").font(Dawn.title(34)).accessibilityAddTraits(.isHeader)
                if let active {
                    activeComparison(active)
                    WakeComparisonResults(comparison: active)
                } else {
                    setup
                }
                let past = store.saved.comparisons.reversed().filter { !$0.isActive }
                if !past.isEmpty {
                    Text("Past comparisons").font(Dawn.title(23)).accessibilityAddTraits(.isHeader)
                    ForEach(past) { comparison in
                        NavigationLink {
                            WakeComparisonDetail(id: comparison.id)
                        } label: {
                            HStack {
                                Label(comparison.alarmLabel, systemImage: "list.bullet.clipboard")
                                Spacer()
                                Text("\(comparison.logged)/\(WakeComparison.target)").font(.subheadline.monospacedDigit())
                                Image(systemName: "chevron.right").font(.caption.bold())
                            }
                            .dawnCard()
                        }
                        .buttonStyle(.plain)
                    }
                }
                NavigationLink {
                    ScrollView {
                        WakeComparisonResults(comparison: .example)
                            .padding(24).frame(maxWidth: 720).frame(maxWidth: .infinity)
                    }
                    .background(Dawn.cream)
                    .navigationTitle("Example results")
                    .navigationBarTitleDisplayMode(.inline)
                } label: {
                    Label("View example results", systemImage: "chart.bar.xaxis")
                        .font(.subheadline.bold()).frame(maxWidth: .infinity, alignment: .leading).dawnCard()
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("comparison-example")
            }
            .padding(24).frame(maxWidth: 720).frame(maxWidth: .infinity)
        }
        .background(Dawn.cream).foregroundStyle(Dawn.ink)
        .toolbar(.visible, for: .navigationBar).navigationBarTitleDisplayMode(.inline)
    }

    private var setup: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Alternate between two routes three times each. Compare how often you finish, how long it takes, and how you feel afterward.")
                .foregroundStyle(Dawn.muted).fixedSize(horizontal: false, vertical: true)
            if let alarm, otherRoutes.indices.contains(otherIndex) {
                Picker("Repeating alarm", selection: Binding(get: { alarm.id }, set: { alarmID = $0; otherIndex = 0 })) {
                    ForEach(store.comparisonAlarms) { choice in
                        Text("\(choice.label) · \(choice.timeText)").tag(choice.id)
                    }
                }
                Text("First route").font(.subheadline.bold())
                Text(alarm.routeText).font(.subheadline).foregroundStyle(Dawn.muted)
                Picker("Second route", selection: $otherIndex) {
                    ForEach(otherRoutes.indices, id: \.self) { index in Text(otherRoutes[index].name).tag(index) }
                }
                let other = otherRoutes[otherIndex]
                Text(other.summary).font(.subheadline).foregroundStyle(Dawn.muted)
                Button {
                    var practice = alarm
                    practice.route = other.steps
                    store.begin(practice, practice: true)
                } label: {
                    Label("Practice the second route", systemImage: "play.circle")
                }
                DawnButton(title: "Start comparison", symbol: "arrow.triangle.branch") {
                    store.startComparison(alarmID: alarm.id, other: other)
                }
                .disabled(store.busy)
                .accessibilityIdentifier("comparison-start")
                Text("A morning counts when you open its route from the alarm. Practice doesn’t count.")
                    .font(.footnote).foregroundStyle(Dawn.muted)
            } else {
                Label("Set and enable a repeating alarm from Morning to begin.", systemImage: "alarm")
                    .font(.subheadline.bold())
            }
        }
        .dawnCard()
    }

    private func activeComparison(_ comparison: WakeComparison) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Label(comparison.alarmLabel, systemImage: "alarm").font(.headline)
            ProgressView(value: Double(comparison.logged), total: Double(WakeComparison.target))
                .tint(Dawn.orange).accessibilityLabel("Mornings logged")
            Text("\(comparison.logged) of \(WakeComparison.target) mornings logged").font(.subheadline.bold())
            if !store.comparisonAlarms.contains(where: { $0.id == comparison.alarmID }) {
                Text("Enable this repeating alarm to continue.").font(.subheadline)
            } else if let current = comparison.mornings.last, current.outcome == .inProgress {
                Text("In progress · \(comparison.route(current.side).name)").font(.subheadline)
            } else {
                Text("Next route · \(comparison.route(comparison.nextSide).name)").font(.subheadline)
            }
            Button("End comparison") { store.endComparison(comparison.id) }
                .font(.subheadline.bold()).disabled(store.busy)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .dawnCard(Dawn.lavender)
    }
}

private struct WakeComparisonDetail: View {
    @Environment(WakeStore.self) private var store
    let id: UUID

    var body: some View {
        ScrollView {
            if let comparison = store.saved.comparisons.first(where: { $0.id == id }) {
                VStack(alignment: .leading, spacing: 16) {
                    WakeComparisonResults(comparison: comparison)
                    if comparison.logged > 0, !store.saved.comparisons.contains(where: \.isActive),
                       let alarm = store.alarms.first(where: { $0.id == comparison.alarmID }) {
                        VStack(alignment: .leading, spacing: 12) {
                            Text("Choose a route for \(alarm.label)").font(Dawn.title(22))
                            ForEach(RouteSide.allCases) { side in
                                let route = comparison.route(side)
                                if route.differs(from: WakeRoute(name: "Current route", steps: alarm.steps)) {
                                    DawnButton(title: "Use \(route.name.lowercased())", symbol: "checkmark") {
                                        Task { _ = await store.applyComparisonRoute(side, comparisonID: id) }
                                    }
                                    .disabled(store.busy)
                                } else {
                                    Label("\(route.name) is set", systemImage: "checkmark.circle.fill")
                                }
                            }
                        }
                        .dawnCard()
                    }
                }
                .padding(24).frame(maxWidth: 720).frame(maxWidth: .infinity)
            }
        }
        .background(Dawn.cream).foregroundStyle(Dawn.ink)
        .navigationTitle("Comparison results").navigationBarTitleDisplayMode(.inline)
    }
}

private struct WakeComparisonResults: View {
    let comparison: WakeComparison

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            if comparison.id == WakeComparison.example.id {
                Label("Example · six fictional mornings", systemImage: "info.circle")
                    .font(.subheadline.bold()).frame(maxWidth: .infinity, alignment: .leading).dawnCard()
                    .accessibilityIdentifier("comparison-example-label")
            }
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .top, spacing: 12) {
                    routeResults(.first).frame(minWidth: 230, maxWidth: .infinity)
                    routeResults(.second).frame(minWidth: 230, maxWidth: .infinity)
                }
                VStack(spacing: 12) {
                    routeResults(.first)
                    routeResults(.second)
                }
            }
            if !comparison.mornings.isEmpty {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Morning log").font(Dawn.title(22)).accessibilityAddTraits(.isHeader)
                    ForEach(comparison.mornings) { morning in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(morning.startedAt.formatted(.dateTime.weekday(.wide).month(.abbreviated).day()))
                                .font(.subheadline.bold())
                            Text("\(comparison.route(morning.side).name) · \(morning.outcome.title)")
                                .font(.subheadline)
                            if let mood = morning.mood { Text(mood).font(.footnote).foregroundStyle(Dawn.muted) }
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading).dawnCard()
            }
        }
        .foregroundStyle(Dawn.ink)
    }

    private func routeResults(_ side: RouteSide) -> some View {
        let route = comparison.route(side)
        let mornings = comparison.mornings.filter { $0.side == side && $0.outcome != .inProgress }
        let finished = mornings.filter { $0.outcome == .finished }.count
        let median = comparison.medianSeconds(side)
        return VStack(alignment: .leading, spacing: 10) {
            Text(route.name).font(Dawn.title(22)).accessibilityAddTraits(.isHeader)
            Text(route.summary).font(.subheadline).fixedSize(horizontal: false, vertical: true)
            ProgressView(value: Double(finished), total: Double(WakeComparison.morningsPerRoute))
                .tint(Dawn.ink).accessibilityHidden(true)
            Text(mornings.isEmpty ? "No mornings logged yet" : "\(finished) of \(mornings.count) logged mornings finished as planned")
                .font(.subheadline.bold()).fixedSize(horizontal: false, vertical: true)
            if let median {
                Text("\(Duration.seconds(median).formatted(.units(allowed: [.minutes, .seconds], width: .abbreviated))) median from opening to saving")
                    .font(.footnote).fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).dawnCard(side == .first ? Dawn.green : Dawn.peach)
    }
}
