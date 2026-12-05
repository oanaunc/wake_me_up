import Foundation

struct WakeRoute: Codable, Equatable {
    let name: String
    let steps: [RitualStep]

    var summary: String { steps.map(\.mission.title).joined(separator: " → ") }

    func differs(from other: Self) -> Bool {
        guard steps.count == other.steps.count else { return true }
        return zip(steps, other.steps).contains { lhs, rhs in
            var otherStep = rhs
            otherStep.id = lhs.id
            return lhs != otherStep
        }
    }

    static let starters = [
        Self(name: "Light and stretch", steps: [RitualStep(mission: .daylight), RitualStep(mission: .stretch)]),
        Self(name: "Focus and march", steps: [RitualStep(mission: .sunTaps), RitualStep(mission: .march)]),
        Self(name: "Breathe and sip", steps: [RitualStep(mission: .breathe), RitualStep(mission: .water)])
    ]
}

enum RouteSide: String, Codable, CaseIterable, Identifiable {
    case first, second
    var id: Self { self }
}

struct WakeComparison: Codable, Identifiable {
    struct Morning: Codable, Identifiable {
        enum Outcome: String, Codable {
            case inProgress, finished, adapted, leftEarly

            var title: String {
                switch self {
                case .inProgress: "In progress"
                case .finished: "Finished"
                case .adapted: "Used a gentle alternative"
                case .leftEarly: "Ended early"
                }
            }
        }

        let id: UUID
        let startedAt: Date
        let side: RouteSide
        var outcome: Outcome = .inProgress
        var seconds: Int?
        var mood: String?
    }

    static let morningsPerRoute = 3
    static var target: Int { morningsPerRoute * RouteSide.allCases.count }

    var id = UUID()
    let alarmID: UUID
    let alarmLabel: String
    let first: WakeRoute
    let second: WakeRoute
    var mornings: [Morning] = []
    var ended = false

    var logged: Int { mornings.filter { $0.outcome != .inProgress }.count }
    var isActive: Bool { !ended && logged < Self.target }
    var nextSide: RouteSide { mornings.count.isMultiple(of: 2) ? .first : .second }
    func route(_ side: RouteSide) -> WakeRoute { side == .first ? first : second }

    mutating func recordStart(sessionID: UUID, at date: Date, calendar: Calendar = .current) -> WakeRoute? {
        guard isActive, mornings.count < Self.target,
              !mornings.contains(where: {
                  $0.outcome == .inProgress || calendar.isDate($0.startedAt, inSameDayAs: date)
              }) else { return nil }
        let side = nextSide
        mornings.append(Morning(id: sessionID, startedAt: date, side: side))
        return route(side)
    }

    mutating func recordEnd(sessionID: UUID, steps: [RitualStep], finishedAt: Date, mood: String?) {
        guard let index = mornings.firstIndex(where: { $0.id == sessionID && $0.outcome == .inProgress }) else { return }
        let original = route(mornings[index].side)
        let completed = WakeRoute(name: original.name, steps: steps)
        mornings[index].outcome = original.differs(from: completed) ? .adapted : .finished
        if mornings[index].outcome == .finished {
            mornings[index].seconds = Int(max(0, finishedAt.timeIntervalSince(mornings[index].startedAt)).rounded())
        }
        mornings[index].mood = mood
    }

    mutating func recordExit(sessionID: UUID) {
        guard let index = mornings.firstIndex(where: { $0.id == sessionID && $0.outcome == .inProgress }) else { return }
        mornings[index].outcome = .leftEarly
    }

    mutating func end() {
        for index in mornings.indices where mornings[index].outcome == .inProgress {
            mornings[index].outcome = .leftEarly
        }
        ended = true
    }

    func medianSeconds(_ side: RouteSide) -> Int? {
        let samples = mornings.filter { $0.side == side }.compactMap(\.seconds).sorted()
        guard !samples.isEmpty else { return nil }
        return (samples[samples.count / 2] + samples[(samples.count - 1) / 2]) / 2
    }

    static let example: Self = {
        var comparison = Self(alarmID: UUID(), alarmLabel: "Weekday alarm", first: WakeRoute.starters[0], second: WakeRoute.starters[1])
        let firstDate = Calendar.current.date(byAdding: .day, value: -7, to: .now) ?? .now
        let times: [Int?] = [69, 108, 81, nil, 73, 132]
        for (index, seconds) in times.enumerated() {
            let date = Calendar.current.date(byAdding: .day, value: index, to: firstDate) ?? firstDate
            comparison.mornings.append(Morning(id: UUID(), startedAt: date, side: comparison.nextSide,
                                               outcome: seconds == nil ? .leftEarly : .finished, seconds: seconds,
                                               mood: seconds == nil ? nil : (index.isMultiple(of: 2) ? "Bright" : "Okay")))
        }
        return comparison
    }()
}
