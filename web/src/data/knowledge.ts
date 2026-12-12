// Structured knowledge base. Every rule the engines use points to an entry here.
// "evidence" = supported by the cited systematic reviews / position stands.
// "heuristic" = a coaching rule of thumb used to turn evidence into a concrete plan.

export interface Source { id: string; cite: string; url?: string }
export interface Rule { id: string; kind: 'evidence' | 'heuristic'; text: string; sources: string[] }

export const SOURCES: Source[] = [
  { id: 'acsm2026', cite: 'American College of Sports Medicine (2026). Resistance Training Prescription for Muscle Function, Hypertrophy, and Physical Performance in Healthy Adults: An Overview of Reviews. Medicine & Science in Sports & Exercise. (137 systematic reviews, 30,000+ participants)', url: 'https://acsm.org/resistance-training-guidelines-update/' },
  { id: 'acsm2009', cite: 'American College of Sports Medicine (2009). Progression Models in Resistance Training for Healthy Adults. Med Sci Sports Exerc 41(3):687–708.' },
  { id: 'schoenfeld2017vol', cite: 'Schoenfeld BJ, Ogborn D, Krieger JW (2017). Dose-response relationship between weekly resistance training volume and increases in muscle mass: a systematic review and meta-analysis. J Sports Sci 35(11):1073–1082.' },
  { id: 'schoenfeld2016freq', cite: 'Schoenfeld BJ, Ogborn D, Krieger JW (2016). Effects of resistance training frequency on measures of muscle hypertrophy: a systematic review and meta-analysis. Sports Med 46(11):1689–1697.' },
  { id: 'pelland2024', cite: 'Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC. The resistance training dose-response: meta-regressions exploring the effects of weekly volume and frequency on muscle hypertrophy and strength gain. SportRxiv preprint.', url: 'https://sportrxiv.org/index.php/server/preprint/view/460' },
  { id: 'robinson2024', cite: 'Robinson ZP, Pelland JC, Remmert JF, et al. (2024). Exploring the dose–response relationship between estimated resistance training proximity to failure, strength gain, and muscle hypertrophy: a series of meta-regressions. Sports Med 54(9).' },
  { id: 'refalo2023', cite: 'Refalo MC, Helms ER, Trexler ET, Hamilton DL, Fyfe JJ (2023). Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy: a systematic review with meta-analysis. Sports Med 53:649–665.' },
  { id: 'schoenfeld2017load', cite: 'Schoenfeld BJ, Grgic J, Ogborn D, Krieger JW (2017). Strength and hypertrophic adaptations between low- vs. high-load resistance training: a systematic review and meta-analysis. J Strength Cond Res 31(12):3508–3523.' },
  { id: 'schoenfeld2016rest', cite: 'Schoenfeld BJ, Pope ZK, Benik FM, et al. (2016). Longer interset rest periods enhance muscle strength and hypertrophy in resistance-trained men. J Strength Cond Res 30(7):1805–1812.' },
  { id: 'swinton2024', cite: 'Swinton PA, Schoenfeld BJ, Murphy A (2024). Dose–response modelling of resistance exercise across outcome domains in strength and conditioning: a meta-analysis. Sports Med 54(6):1579–1594.', url: 'https://doi.org/10.1007/s40279-024-02006-3' },
  { id: 'zourdos2016', cite: 'Zourdos MC, Klemp A, Dolan C, et al. (2016). Novel resistance training–specific rating of perceived exertion scale measuring repetitions in reserve. J Strength Cond Res 30(1):267–275.' },
  { id: 'morton2018', cite: 'Morton RW, Murphy KT, McKellar SR, et al. (2018). A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults. Br J Sports Med 52(6):376–384.' },
  { id: 'jager2017', cite: 'Jäger R, Kerksick CM, Campbell BI, et al. (2017). International Society of Sports Nutrition Position Stand: protein and exercise. J Int Soc Sports Nutr 14:20.' },
  { id: 'mifflin1990', cite: 'Mifflin MD, St Jeor ST, Hill LA, et al. (1990). A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr 51(2):241–247.' },
  { id: 'helms2014', cite: 'Helms ER, Aragon AA, Fitschen PJ (2014). Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation. J Int Soc Sports Nutr 11:20.' },
  { id: 'iraki2019', cite: 'Iraki J, Fitschen P, Espinar S, Helms E (2019). Nutrition recommendations for bodybuilders in the off-season: a narrative review. Sports 7(7):154.' },
  { id: 'garthe2011', cite: 'Garthe I, Raastad T, Refsnes PE, Koivisto A, Sundgot-Borgen J (2011). Effect of two different weight-loss rates on body composition and strength and power-related performance in elite athletes. Int J Sport Nutr Exerc Metab 21(2):97–104.' },
  { id: 'kreider2017', cite: 'Kreider RB, Kalman DS, Antonio J, et al. (2017). ISSN position stand: safety and efficacy of creatine supplementation in exercise, sport, and medicine. J Int Soc Sports Nutr 14:18.' },
  { id: 'coleman2024', cite: 'Coleman M, Burke R, Augustin F, et al. (2024). Gaining more from doing less? The effects of a one-week deload period during supervised resistance training on muscular adaptations. PeerJ 12:e16777.' },
  { id: 'who2020', cite: 'Bull FC, et al. (2020). World Health Organization 2020 guidelines on physical activity and sedentary behaviour. Br J Sports Med 54:1451–1462.' },
  { id: 'behm2011', cite: 'Behm DG, Chaouachi A (2011). A review of the acute effects of static and dynamic stretching on performance. Eur J Appl Physiol 111(11):2633–2651.' },
  { id: 'herbert2011', cite: 'Herbert RD, de Noronha M, Kamper SJ (2011). Stretching to prevent or reduce muscle soreness after exercise. Cochrane Database Syst Rev (7):CD004577.' },
  { id: 'maeo2023', cite: 'Maeo S, Wu Y, Huang M, et al. (2023). Triceps brachii hypertrophy is substantially greater after elbow extension training performed in the overhead versus neutral arm position. Eur J Sport Sci 23(7):1240–1250.', url: 'https://pubmed.ncbi.nlm.nih.gov/35819335/' },
  { id: 'maeo2021', cite: 'Maeo S, Huang M, Wu Y, et al. (2021). Greater hamstrings muscle hypertrophy but similar damage protection after training at long versus short muscle lengths. Med Sci Sports Exerc 53(4):825–837.', url: 'https://pubmed.ncbi.nlm.nih.gov/33009197/' },
  { id: 'kubo2019', cite: 'Kubo K, Ikebukuro T, Yata H (2019). Effects of squat training with different depths on lower limb muscle volumes. Eur J Appl Physiol 119:1933–1942.', url: 'https://link.springer.com/article/10.1007/s00421-019-04181-y' },
  { id: 'kassiano2023', cite: 'Kassiano W, Costa B, Nunes JP, et al. (2023). Which ROMs lead to Rome? A systematic review of the effects of range of motion on muscle hypertrophy. J Strength Cond Res 37(5):1135–1144.', url: 'https://pubmed.ncbi.nlm.nih.gov/36662126/' },
  { id: 'curls2025', cite: 'Distinct muscle growth and strength adaptations after preacher and incline biceps curls (2025). Int J Sports Med 46(5):334–343.', url: 'https://pubmed.ncbi.nlm.nih.gov/39809454/' },
  { id: 'nih-lactose', cite: 'NIDDK (NIH). Eating, Diet, & Nutrition for Lactose Intolerance — many people with lactose intolerance can tolerate small amounts; lactose-free milk and hard cheeses are commonly tolerated.', url: 'https://www.niddk.nih.gov/health-information/digestive-diseases/lactose-intolerance/eating-diet-nutrition' },
];

export const RULES: Rule[] = [
  { id: 'freq2', kind: 'evidence', text: 'Train each major muscle group at least twice per week. When weekly volume is equal, frequency matters less, but 2×/week is a reliable default for most people.', sources: ['schoenfeld2016freq', 'acsm2026', 'pelland2024'] },
  { id: 'volume', kind: 'evidence', text: 'More weekly hard sets per muscle produce more growth, with diminishing returns. Roughly 10+ hard sets per muscle per week is a good hypertrophy target.', sources: ['schoenfeld2017vol', 'acsm2026', 'pelland2024'] },
  { id: 'loadRange', kind: 'evidence', text: 'Muscle grows across a wide range of loads (roughly 6–30 reps) if sets are taken close to failure; heavier loads (≥80% 1RM, ~1–6 reps) are better for maximal strength.', sources: ['schoenfeld2017load', 'acsm2026'] },
  { id: 'proximity', kind: 'evidence', text: 'Sets should be taken close to failure for growth, but training to absolute failure on every set is not necessary. Stopping 0–3 reps short (RIR 0–3) works well.', sources: ['refalo2023', 'robinson2024', 'acsm2026'] },
  { id: 'rest', kind: 'evidence', text: 'Longer rest (≈2–3 min) between sets of big compound lifts supports more total work, strength and growth than very short rest.', sources: ['schoenfeld2016rest'] },
  { id: 'consistency', kind: 'evidence', text: 'Consistency and effort matter more than any specific program detail; the best program is the one you can stick to.', sources: ['acsm2026'] },
  { id: 'progressive', kind: 'evidence', text: 'Progressive overload — gradually increasing load, reps or sets over time — is required for continued progress.', sources: ['acsm2009', 'acsm2026'] },
  { id: 'rir', kind: 'evidence', text: 'Reps in reserve (RIR) is a practical, validated way to rate how hard a set was.', sources: ['zourdos2016'] },
  { id: 'longLength', kind: 'evidence', text: 'Training muscles through a full range, with load in the stretched position, tends to build more muscle than training only in the shortened half. That is why Forma uses overhead triceps extensions, seated leg curls, incline curls and deep squats.', sources: ['kassiano2023', 'maeo2023', 'maeo2021', 'kubo2019', 'curls2025'] },
  { id: 'isoCloser', kind: 'heuristic', text: 'Isolation lifts (curls, raises, extensions) are taken one rep closer to failure than big compound lifts: closer to failure means more growth, and small lifts carry less fatigue and injury risk.', sources: ['robinson2024', 'refalo2023'] },
  { id: 'learning', kind: 'heuristic', text: 'Complete beginners spend their first two weeks a little lighter (about 4 reps in reserve) to learn technique before effort ramps up.', sources: ['acsm2026'] },
  { id: 'deload', kind: 'heuristic', text: 'Plan a lighter week every 4–6 weeks (about half the sets, easier effort). Evidence is mixed — a deload did not improve gains in one trial — so it is used here mainly to manage fatigue and joints.', sources: ['coleman2024'] },
  { id: 'order', kind: 'heuristic', text: 'Order exercises from big multi-joint lifts to smaller isolation work, and never train the same muscle group hard on back-to-back days.', sources: ['acsm2009'] },
  { id: 'doubleProg', kind: 'heuristic', text: 'Double progression: keep the weight until every set reaches the top of the rep range with good form, then add the smallest available increment.', sources: ['acsm2009'] },
  { id: 'startLoad', kind: 'heuristic', text: 'Starting weights are estimates from body weight and experience. The first session is a calibration — adjust so the last set ends with ~2–3 reps in reserve.', sources: [] },
  { id: 'protein', kind: 'evidence', text: 'About 1.6 g protein per kg body weight per day maximises the muscle-building benefit for most people; up to ~2.2 g/kg is reasonable, especially in a calorie deficit.', sources: ['morton2018', 'jager2017'] },
  { id: 'bmr', kind: 'evidence', text: 'Resting energy is estimated with the Mifflin-St Jeor equation, then multiplied by an activity factor. It is an estimate — the weekly weight trend is used to correct it.', sources: ['mifflin1990'] },
  { id: 'gainRate', kind: 'heuristic', text: 'For lean muscle gain aim for about 0.25–0.5% of body weight per week (≈ +10–15% calories). Faster gain adds more fat.', sources: ['iraki2019'] },
  { id: 'lossRate', kind: 'evidence', text: 'Losing about 0.5–1% of body weight per week with high protein and continued lifting preserves muscle and strength better than faster loss.', sources: ['garthe2011', 'helms2014'] },
  { id: 'fat', kind: 'heuristic', text: 'Dietary fat is kept at roughly 25–30% of calories (and not below ~0.6 g/kg) to support hormones and food enjoyment; carbohydrates fill the rest to fuel training.', sources: ['helms2014', 'iraki2019'] },
  { id: 'creatine', kind: 'evidence', text: 'Creatine monohydrate (3–5 g/day) is safe for healthy people and improves strength and lean mass gains when combined with training.', sources: ['kreider2017'] },
  { id: 'lactose', kind: 'evidence', text: 'Lactose-free milk and aged hard cheeses contain little or no lactose; many people with lactose intolerance tolerate small amounts spread through the day.', sources: ['nih-lactose'] },
  { id: 'warmup', kind: 'evidence', text: 'Warm up with light cardio and dynamic movements before lifting; long static stretches (>60 s per muscle) right before training can slightly reduce strength and power.', sources: ['behm2011'] },
  { id: 'stretchSoreness', kind: 'evidence', text: 'Stretching after exercise does not meaningfully reduce next-day muscle soreness; use it for flexibility and relaxation.', sources: ['herbert2011'] },
  { id: 'who', kind: 'evidence', text: 'Adults benefit from muscle-strengthening activity on 2+ days per week plus regular aerobic activity.', sources: ['who2020'] },
];

export const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));
export const SOURCE_BY_ID = Object.fromEntries(SOURCES.map((s) => [s.id, s]));
