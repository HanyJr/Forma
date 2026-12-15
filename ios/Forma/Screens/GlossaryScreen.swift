import SwiftUI

/// Plain-language explanations of gym words and abbreviations used in Forma.
enum Glossary {
    struct Term: Identifiable, Hashable { let id: String; let word: String; let short: String; let long: String; let example: String? }
    @MainActor static var terms: [Term] { [
        Term(id: "rir", word: t("Reps left (RIR)"), short: t("RIR = Reps In Reserve"),
             long: t("How many more good reps you could still have done when you stopped the set. Forma uses it to choose your next weight."),
             example: t("You did 10 reps and could have done 2 more → 2 left. Couldn’t do even one more → 0 left (failure). Aim for 1–3 left on most sets.")),
        Term(id: "rep", word: t("Rep"), short: t("One repetition"), long: t("One full movement: lift the weight up and lower it back down once."), example: t("10 reps = you did the movement 10 times in a row.")),
        Term(id: "set", word: t("Set"), short: t("A group of reps"), long: t("A group of reps done in a row, followed by a rest."), example: t("3 × 8–12 = 3 sets of 8 to 12 reps each.")),
        Term(id: "range", word: t("8–12 (rep range)"), short: t("Your target reps"), long: t("Do at least the low number with good form. When you can do the high number on every set, Forma raises the weight."), example: nil),
        Term(id: "kg", word: t("kg / Each hand"), short: t("Weight to use"), long: t("The weight for that set in kilograms. For dumbbells, “each hand” means the weight of one dumbbell."), example: t("14 kg each hand = one 14 kg dumbbell in each hand.")),
        Term(id: "body", word: t("Body (bodyweight)"), short: t("No extra weight"), long: t("The exercise uses your own body weight, like push-ups or plank."), example: nil),
        Term(id: "rest", word: t("Rest"), short: t("Break between sets"), long: t("The pause between sets so your muscles recover. Big lifts need 2–3 minutes, small ones 1–1.5 minutes."), example: nil),
        Term(id: "failure", word: t("Failure"), short: t("0 reps left"), long: t("When you can’t do another rep with good form. Going to failure on every set slows recovery, so Forma keeps you 1–3 reps away from it."), example: nil),
        Term(id: "overload", word: t("Progressive overload"), short: t("Slowly doing more"), long: t("Adding a little weight or a rep over time. This is what makes muscles grow, and Forma does it for you."), example: nil),
        Term(id: "warmup", word: t("Warm-up sets"), short: t("Light practice sets"), long: t("Lighter sets before your working sets to get the muscles and joints ready. They don’t count toward your sets."), example: nil),
        Term(id: "deload", word: t("Deload"), short: t("An easier week"), long: t("Every few weeks the weights and sets drop for one week so your body can recover and come back stronger."), example: nil),
        Term(id: "compound", word: t("Compound / Isolation"), short: t("Big lift / small lift"), long: t("Compound exercises use several muscles at once (squat, row, bench press). Isolation exercises work one muscle (curl, calf raise)."), example: nil),
        Term(id: "split", word: t("Split"), short: t("How the week is divided"), long: t("Upper / Lower: upper-body days and lower-body days. Push / Pull / Legs: pushing muscles, pulling muscles, then legs. Full body: everything each session."), example: nil),
        Term(id: "abbr", word: t("DB · BB · KB"), short: t("Dumbbell · Barbell · Kettlebell"), long: t("Short names for the equipment. A barbell is the long bar you load plates on."), example: nil),
        Term(id: "e1rm", word: t("Est. max (e1RM)"), short: t("Estimated one-rep max"), long: t("The heaviest weight you could probably lift once, worked out from your sets. Used only to track strength — you never need to test it."), example: nil),
        Term(id: "volume", word: t("Weekly sets (volume)"), short: t("Hard sets per muscle"), long: t("How many working sets each muscle gets in a week. About 10–20 is the growth zone for most people."), example: nil),
        Term(id: "tempo", word: t("Tempo"), short: t("Speed of a rep"), long: t("How fast you lift and lower. Lower the weight slowly (about 2–3 seconds) and lift with control."), example: nil),
        Term(id: "kcal", word: t("kcal · Protein"), short: t("Food energy · building block"), long: t("kcal (calories) is the energy in food. Protein (in grams) rebuilds muscle after training; Forma sets a daily target for you."), example: nil),
    ] }
}

struct GlossaryScreen: View {
    var focus: String? = nil
    @State private var query = ""
    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text(t("Gym words explained")).font(Typo.display(34)).displayCase()
                    Text(t("Every short word and abbreviation in Forma, in plain language.")).font(.subheadline).foregroundStyle(Pulse.dim)
                    ForEach(Glossary.terms.filter { query.isEmpty || ($0.word + $0.short + $0.long).localizedCaseInsensitiveContains(query) }) { term in
                        Card(style: term.id == focus ? .outlined : .plain) {
                            Text(term.word).font(.headline)
                            Text(term.short).font(.subheadline.weight(.semibold)).foregroundStyle(Pulse.accentText).padding(.top, 2)
                            Text(term.long).font(.subheadline).padding(.top, 6).fixedSize(horizontal: false, vertical: true)
                            if let ex = term.example {
                                Label(ex, systemImage: "lightbulb").font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 6)
                            }
                        }
                        .id(term.id)
                    }
                }
                .padding(20)
            }
            .searchable(text: $query, prompt: t("Search words"))
            .background { Aurora() }
            .onAppear { if let focus { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { withAnimation { proxy.scrollTo(focus, anchor: .top) } } } }
        }
    }
}

struct GlossaryRoute: Identifiable { let id: String }
