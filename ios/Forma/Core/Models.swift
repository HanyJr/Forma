import Foundation

// Screen data produced by the engine (web/src/core/vm.ts). Strings arrive translated.

struct Rating: Decodable, Hashable { let tier: String; let why: String }
struct ExRef: Decodable, Hashable, Identifiable { let id: String; let name: String; let anim: String; let primary: String; let rating: Rating }
struct AltEx: Decodable, Hashable, Identifiable { let id: String; let name: String; let anim: String; let primary: String; let rating: Rating; let sensitive: Bool; let diff: String?; let diffLabel: String?; let kit: String?; let group: String? }
struct SmartVM: Decodable, Hashable, Identifiable { let id: String; let kind: String; let title: String; let text: String; let undo: String?; let undoLabel: String? }
struct MuscleVM: Decodable, Hashable, Identifiable { var id: String { group }; let group: String; let label: String; let role: String; let roleLabel: String; let location: String; let job: String; let look: String }
struct IdLabel: Decodable, Hashable, Identifiable { let id: String; let label: String }
struct Option: Decodable, Hashable, Identifiable { let id: String; let label: String; let hint: String? }
struct DatePoint: Decodable, Hashable { let date: String; let y: Double }

struct Meta: Decodable { let lang: String; let theme: String; let media: String; let hasProfile: Bool; let active: Bool; let version: String }

struct DayVM: Decodable, Hashable, Identifiable {
    var id: String { date }
    let date: String; let dow: String; let day: Int; let train: Bool; let done: Bool; let isToday: Bool; let skipped: Bool; let tag: String; let type: String?
}

struct PlannedVM: Decodable, Hashable, Identifiable {
    var id: String { slot }
    let index: Int; let slot: String; let role: String; let roleLabel: String; let ex: ExRef
    let sets: Int; let repLo: Int; let repHi: Int; let timed: Bool; let rir: Int; let rest: Int; let restText: String
    let weight: Double; let weightText: String; let status: String; let note: String
    let lastText: String?; let lastWeightText: String?; let adj: Int; let adjText: String?
}

struct ProposalVM: Decodable, Hashable, Identifiable {
    let id: String; let source: String; let label: String; let title: String; let why: String; let evidence: String?; let status: String
}

struct NoteVM: Decodable, Hashable, Identifiable { let id: String; let tone: String; let title: String; let lines: [String] }

struct TodayVM: Decodable {
    struct Session: Decodable {
        struct Change: Decodable, Hashable { let name: String; let up: Bool; let text: String }
        let type: String; let title: String; let focus: String; let minutes: Int; let eyebrow: String; let weekLabel: String
        let chips: [String]; let more: Int; let exercises: [PlannedVM]; let changes: [Change]
    }
    struct Week: Decodable { let done: Int; let total: Int; let days: [DayVM] }
    struct Weight: Decodable { let kg: Double; let delta: Double?; let good: Bool?; let today: Double? }
    struct Checks: Decodable { let sleep: Int?; let energy: Int?; let soreness: Int? }
    struct Photos: Decodable { let due: Bool; let first: Bool; let text: String }
    let eyebrow: String; let greeting: String; let streak: Int; let mode: String; let activeTitle: String?; let nextText: String?
    let session: Session?; let week: Week; let protein: Int; let kcal: Int; let carbs: Int; let fat: Int
    let weight: Weight; let nutritionCheck: String?; let checks: Checks; let notes: [NoteVM]; let posture: Bool; let photos: Photos
    let review: [String]; let proposals: [ProposalVM]; let readinessAsked: Bool
    let skip: SkipVM; let easyNext: String?; let smart: [SmartVM]?; let tip: String?
}

struct SkipVM: Decodable {
    struct Done: Decodable { let reason: String; let note: String?; let text: String; let reasonId: String }
    struct Reason: Decodable, Hashable, Identifiable { let id: String; let label: String; let icon: String }
    let done: Done?; let session: String; let dateText: String; let reasons: [Reason]
    let moveTitle: String; let moveSub: String; let dropTitle: String; let dropSub: String; let tomorrowLabel: String
    let sickNote: String; let painNote: String
}

struct TrainingDaysVM: Decodable {
    struct Day: Decodable, Hashable, Identifiable { let id: Int; let short: String; let long: String; let on: Bool; let thisWeek: Bool }
    let week: [Day]; let count: Int; let summary: String; let pattern: String; let overridden: Bool; let overrideText: String?
}

struct WorkoutVM: Decodable {
    struct Badge: Decodable, Hashable { let kind: String; let text: String }
    struct Target: Decodable, Hashable { let sets: Int; let repLo: Int; let repHi: Int; let rir: Int; let weight: Double; let rest: Int; let restText: String; let weightText: String }
    struct Lift: Decodable, Hashable { let backTo: Double; let text: String }
    struct Plates: Decodable, Hashable { let label: String; let text: String; let closest: String? }
    struct SetVM: Decodable, Hashable { let weight: Double; let reps: Int; let rir: Int?; let done: Bool; let failed: Bool }
    struct Exercise: Decodable, Hashable, Identifiable {
        var id: Int { index }
        let index: Int; let ex: ExRef; let kind: String; let perHand: Bool; let timed: Bool; let target: Target; let summary: String
        let badge: Badge; let allDone: Bool; let tooHeavy: Bool; let pain: Bool; let firstTime: Bool
        let lastText: String?; let note: String?; let couldntLift: Lift?; let warmupSets: String?; let askWeight: String?
        let weightStep: Double; let weightHeader: String; let plates: Plates?; let sets: [SetVM]; let dropStep: [Double]?
        let formTip: String?
    }
    let id: String; let title: String; let startedAt: Double; let weekLabel: String; let doneSets: Int; let totalSets: Int
    let warmupDone: Bool; let cooldownDone: Bool; let exercises: [Exercise]
    let technique: Bool?; let techniqueRules: [String]?
}

struct FinishVM: Decodable {
    struct Muscle: Decodable, Hashable, Identifiable { var id: String { group }; let group: String; let label: String; let askSoreness: Bool }
    let doneSets: Int; let muscles: [Muscle]; let note: String; let joints: [IdLabel]
}

struct SummaryVM: Decodable {
    struct Next: Decodable, Hashable { let name: String; let status: String; let text: String; let adj: Int }
    let stats: String; let prs: [String]; let changes: [String]; let sensitive: [Sensitive]; let next: [Next]
    struct Sensitive: Decodable, Hashable, Identifiable { let id: String; let text: String }
}

struct PlanVM: Decodable {
    struct Rec: Decodable { let title: String; let isCurrent: Bool; let reasons: [String] }
    struct Session: Decodable { let title: String; let focus: String; let minutes: Int; let exercises: [PlannedVM] }
    struct Volume: Decodable, Hashable, Identifiable { var id: String { group }; let group: String; let label: String; let sets: Double }
    let split: String; let splitId: String; let sub: String; let weekLabel: String; let rec: Rec; let splitPref: String
    let splits: [IdLabel]; let pplNote: String?; let days: [DayVM]; let sessions: [IdLabel]; let selected: String
    let session: Session; let volume: [Volume]; let volumeNote: String; let started: String
    let trainingDays: TrainingDaysVM
}

struct BodyMapVM: Decodable {
    struct Muscle: Decodable, Hashable, Identifiable {
        var id: String { group }
        let group: String; let label: String; let done: Double; let planned: Double; let target: Double; let level: Double; let adj: Int; let text: String
    }
    let title: String; let legend: [String]; let muscles: [Muscle]
}

struct NutritionVM: Decodable {
    struct Targets: Decodable { let kcal: Int; let p: Int; let c: Int; let f: Int; let fiber: Int; let water: Double; let lines: [String]; let pace: String }
    struct Totals: Decodable, Hashable { let kcal: Double; let p: Double; let c: Double; let f: Double }
    struct Item: Decodable, Hashable, Identifiable { var id: String { food }; let food: String; let g: Double; let name: String; let kcal: Int; let detail: String }
    struct Meal: Decodable, Hashable { let kind: String; let label: String; let title: String; let kcal: Int; let protein: Int; let items: [Item] }
    struct Day: Decodable, Hashable { let dow: String; let training: Bool; let label: String; let totals: Totals; let meals: [Meal] }
    struct Grocery: Decodable, Hashable { let aisle: String; let items: [GItem] }
    struct GItem: Decodable, Hashable, Identifiable { var id: String { food }; let food: String; let name: String; let label: String }
    struct Excluded: Decodable, Hashable, Identifiable { let id: String; let name: String }
    let eyebrow: String; let todayIndex: Int; let targets: Targets; let days: [Day]; let notes: [String]; let evidence: [String]
    let excluded: [Excluded]; let lactoseFree: Bool; let mealsPerDay: Int; let grocery: [Grocery]
}

struct FoodVM: Decodable {
    struct Alt: Decodable, Hashable, Identifiable { let id: String; let name: String; let detail: String }
    let id: String; let name: String; let pills: [String]; let alts: [Alt]; let swapped: Bool
}
struct ShakeVM: Decodable {
    struct Item: Decodable, Hashable { let foodId: String; let grams: Double; let name: String; let detail: String; let step: Double }
    struct Add: Decodable, Hashable { let foodId: String; let name: String; let grams: Double }
    let pills: [String]; let items: [Item]; let addable: [Add]
}

struct ProgressVM: Decodable {
    struct Point: Decodable, Hashable { let date: String; let kg: Double; let avg: Double }
    struct Measure: Decodable, Hashable { let date: String; let text: String }
    struct LastMeasure: Decodable { let chest: Double?; let arm: Double?; let waist: Double?; let thigh: Double? }
    struct Review: Decodable, Hashable, Identifiable { let id: String; let title: String; let summary: [String]; let proposals: [ProposalVM] }
    struct Body: Decodable { let current: Double; let avg: Double?; let since: Double?; let trend: [Point]; let note: String; let measures: [Measure]; let lastMeasure: LastMeasure?; let reviews: [Review] }
    struct WeightRow: Decodable, Hashable, Identifiable { let id: String; let name: String; let status: String; let text: String }
    struct Lift: Decodable, Hashable, Identifiable { let id: String; let name: String; let pr: String?; let e1rm: Double?; let points: [DatePoint] }
    struct Strength: Decodable { let weights: [WeightRow]; let lifts: [Lift] }
    struct Row: Decodable, Hashable { let name: String; let sets: String }
    struct Item: Decodable, Hashable, Identifiable { let id: String; let title: String; let meta: String; let rows: [Row] }
    struct History: Decodable { let workouts: Int; let sets: Int; let exercises: Int; let items: [Item] }
    struct InBody: Decodable {
        struct Row: Decodable, Hashable { let label: String; let value: String; let delta: String? }
        struct Hist: Decodable, Hashable, Identifiable { let id: String; let date: String; let text: String }
        let has: Bool; let date: String?; let rows: [Row]; let lines: [String]; let history: [Hist]; let tips: String
    }
    let body: Body; let strength: Strength; let history: History; let inbody: InBody?
}

struct PhotosVM: Decodable {
    struct Status: Decodable { let due: Bool; let first: Bool; let title: String; let text: String; let nextDate: String }
    struct Shots: Decodable, Hashable { let front: String?; let side: String?; let back: String? }
    struct PhotoSet: Decodable, Hashable, Identifiable { let id: String; let date: String; let dateText: String; let short: String; let weight: Double?; let shots: Shots }
    let status: Status; let sets: [PhotoSet]; let poses: [IdLabel]
}

struct ExerciseVM: Decodable {
    struct Video: Decodable { let yt: String; let start: Double; let end: Double?; let short: Bool; let credit: String }
    struct Hist: Decodable, Hashable { let date: String; let sets: String }
    let id: String; let name: String; let anim: String; let primary: String; let rating: Rating; let eyebrow: String; let secondary: String
    let setup: String; let steps: [String]; let breathing: String; let rom: String; let mistakes: [String]; let safety: [String]
    let warning: String?; let video: Video; let highlight: [String]; let history: [Hist]; let trend: [DatePoint]; let alts: [AltEx]
    let musclesIntro: String?; let muscles: [MuscleVM]?; let formTip: String?
    let catalog: Bool?; let photos: [String]?; let addTo: [IdLabel]?; let inPlan: [String]?
}

struct RoutineVM: Decodable {
    struct Move: Decodable, Hashable, Identifiable { let id: String; let name: String; let anim: String; let dose: String; let seconds: Int; let cue: String; let highlight: [String] }
    struct Video: Decodable { let yt: String; let title: String }
    let kind: String; let title: String; let eyebrow: String; let video: Video; let why: String?; let moves: [Move]; let doneLabel: String
}

struct CoachVM: Decodable {
    struct Msg: Decodable, Hashable { let role: String; let text: String; let proposals: [ProposalVM] }
    let chat: [Msg]; let quick: [String]
}

struct SettingsVM: Decodable {
    let theme: String; let lang: String; let media: String; let name: String; let body: String; let level: String; let days: String
    let session: String; let calorieAdjust: Double; let weekStartsOn: Int; let sources: [String]; let smartSteps: Bool?; let blocked: [IdLabel]?
}

// MARK: - Profile (edited in setup, sent back to the engine as-is)

struct ShakeItem: Codable, Hashable { var foodId: String; var grams: Double }
struct Health: Codable, Hashable {
    var meds: [String]; var medNames: String; var flags: [String]; var cleared: Bool; var posture: [String]; var sleepHours: Double; var priority: [String]
}
struct Profile: Codable, Hashable {
    var name: String; var sex: String; var age: Int; var heightCm: Double; var weightKg: Double
    var experience: String; var trainingYears: Double; var goal: String; var trainingDays: [Int]; var sessionMinutes: Int
    var equipment: [String]; var limitations: [String]; var splitPref: String; var activity: String; var mealsPerDay: Int
    var lactoseFree: Bool; var excludedFoods: [String]; var foodSwaps: [String: String]
    var shake: Shake; var calorieAdjust: Double; var volumeAdjust: Double; var units: String; var weekStartsOn: Int; var health: Health
    var smartSteps: Bool?
    struct Shake: Codable, Hashable { var enabled: Bool; var items: [ShakeItem]; var name: String }
}

struct OnboardingVM: Decodable {
    struct Gain: Decodable { let title: String; let text: String }
    struct Rec: Decodable { let title: String; let reasons: [String] }
    struct Day: Decodable, Hashable, Identifiable { let id: Int; let label: String }
    struct Equip: Decodable, Hashable, Identifiable { let id: String; let label: String; let items: [String] }
    let profile: Profile; let hasProfile: Bool; let lang: String; let bmiText: String; let gainHint: Gain?; let experienceText: String
    let rec: Rec; let splits: [IdLabel]; let goals: [Option]; let activities: [Option]; let days: [Day]; let equipment: [Equip]
    let limits: [Option]; let meds: [Option]; let screening: [Option]; let posture: [Option]; let priority: [Option]
    let shakeText: String; let defaultShake: [ShakeItem]
}

/// Numbers read from a photo of an InBody sheet (any may be missing).
struct InBodyParse: Decodable { let weight: Double?; let smm: Double?; let fatKg: Double?; let fatPct: Double?; let bmr: Double?; let visceral: Double? }

/// Every exercise for search (curated first, then the full library).
struct LibraryVM: Decodable {
    struct Item: Decodable, Hashable, Identifiable { let id: String; let name: String; let anim: String; let primary: String; let group: String; let kit: String; let kitLabel: String; let curated: Bool; let blocked: Bool }
    let groups: [IdLabel]; let kits: [IdLabel]; let items: [Item]
}
