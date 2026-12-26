import type { Group } from './data/exercises';
import type { Equip, Limitation } from './data/exercises';

export type Sex = 'male' | 'female';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type Goal = 'muscle' | 'weightGain' | 'fatLoss' | 'recomp' | 'strength' | 'general';
export type SplitKind = 'fullBody' | 'upperLower' | 'ppl' | 'ulppl';
export type SplitPref = 'recommended' | SplitKind;
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active';
export type SessionType = 'upperA' | 'upperB' | 'lowerA' | 'lowerB' | 'push' | 'pull' | 'legs' | 'fullA' | 'fullB' | 'fullC';

export type Posture = 'roundShoulders' | 'forwardHead' | 'deskJob';
export type MedFlag = 'betaBlocker' | 'bpOther' | 'asthma' | 'diabetes' | 'other';
export type HealthFlag = 'heart' | 'chestPain' | 'dizzy' | 'doctorLimit';
export type Priority = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'glutes' | 'abs';
/** Answers that shape the plan: medicines, pre-exercise screening (PAR-Q style), posture, lifestyle. */
export interface Health { meds: MedFlag[]; medNames: string; flags: HealthFlag[]; cleared: boolean; posture: Posture[]; sleepHours: number; priority: Priority[] }

export interface ShakeItem { foodId: string; grams: number }

export interface Profile {
  name: string;
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  experience: Experience;
  trainingYears: number;
  goal: Goal;
  trainingDays: number[];       // 0 = Sunday … 6 = Saturday
  sessionMinutes: number;
  equipment: Equip[];
  limitations: Limitation[];
  splitPref: SplitPref;
  activity: Activity;
  mealsPerDay: number;          // not counting the shake
  lactoseFree: boolean;
  excludedFoods: string[];
  foodSwaps: Record<string, string>; // preferred replacement for a food
  shake: { enabled: boolean; items: ShakeItem[]; name: string };
  calorieAdjust: number;        // kcal added by approved weekly reviews
  volumeAdjust: number;         // multiplier on sets from approved reviews (1 = normal)
  /** Exercises never to use (e.g. the trainer said no) */
  blockedExercises?: string[];
  /** Body fat % from the latest InBody scan (calories from lean mass) */
  bodyFatPct?: number;
  /** Automatic easier exercise when one is too hard (default on) */
  smartSteps?: boolean;
  units: 'kg';
  weekStartsOn: number;         // 6 = Saturday
  health: Health;
}

export interface SetLog { weight: number; reps: number; rir?: number; done: boolean; failed?: boolean; seconds?: number }
export interface ExerciseLog { exerciseId: string; slot: string; sets: SetLog[]; pain?: boolean; tooHeavy?: boolean; note?: string; target: { sets: number; repLo: number; repHi: number; rir: number; weight: number; rest: number } }
/** Post-workout check-in for one muscle (RP-style). pump 1 low–3 great; sore 1 never sore … 4 still sore; work 1 easy … 4 too much. */
export interface MuscleCheck { group: Group; pump?: 1 | 2 | 3; sore?: 1 | 2 | 3 | 4; work?: 1 | 2 | 3 | 4 }
export type SkipReason = 'sick' | 'pain' | 'busy' | 'travel' | 'tired' | 'other' | 'moved';

export interface WorkoutLog { checks?: MuscleCheck[]; warmupDone?: boolean; cooldownDone?: boolean; id: string; date: string; sessionType: SessionType; seq: number; week: number; startedAt: number; finishedAt?: number; exercises: ExerciseLog[]; deload: boolean; skipped?: boolean; skipReason?: SkipReason; skipNote?: string; skipMode?: 'move' | 'drop'; rating?: number }

export interface WeightEntry { date: string; kg: number }
export interface MeasureEntry { date: string; waist?: number; chest?: number; arm?: number; thigh?: number; bodyFat?: number }
export type Pose = 'front' | 'side' | 'back';
/** One progress-photo session (usually monthly). Image files live on the phone, not in the state JSON. */
export interface PhotoSet { id: string; date: string; weight?: number; shots: Partial<Record<Pose, string>> }
export interface DayCheck { date: string; nutrition?: 'yes' | 'partly' | 'no'; sleep?: number; energy?: number; soreness?: number; stress?: number }

export interface Proposal {
  id: string;
  createdAt: string;
  title: string;
  why: string;
  evidence?: string[];
  action:
    | { kind: 'calories'; delta: number }
    | { kind: 'volume'; factor: number }
    | { kind: 'deloadNow' }
    | { kind: 'swap'; slot: string; from: string; to: string }
    | { kind: 'days'; days: number[] }
    | { kind: 'split'; split: SplitPref }
    | { kind: 'weekDays'; weekStart: string; days: number[] }
    | { kind: 'excludeFood'; food: string }
    | { kind: 'limitation'; limitation: string }
    | { kind: 'none' };
  status: 'pending' | 'approved' | 'dismissed';
  source: 'weekly' | 'coach' | 'inbody';
}

export interface WeeklyReview { id: string; weekStart: string; createdAt: string; summary: string[]; metrics: Record<string, number | string>; proposalIds: string[] }

export interface ChatMsg { role: 'user' | 'coach'; text: string; at: number; proposals?: string[] }

/** One body-composition scan (InBody). Limb values are lean mass in kg. */
export interface InBodyScan { id: string; date: string; weight?: number; smm?: number; fatKg?: number; fatPct?: number; bmr?: number; visceral?: number; leftArm?: number; rightArm?: number; trunk?: number; leftLeg?: number; rightLeg?: number }

/** An exercise that was too hard, temporarily replaced by an easier one for the same muscles */
export interface EasierStep { from: string; to: string; since: string; reason: 'hard' | 'pain' }
export interface SmartEvent { date: string; slot: string; from: string; to: string; kind: 'easier' | 'back'; reason?: 'hard' | 'pain' }

export interface AppState {
  version: 1;
  profile: Profile | null;
  programStart: string;          // ISO date (Monday-aligned not required)
  seq: number;                   // number of sessions completed/skipped (rotation pointer)
  swaps: Record<string, string>; // slotKey -> exerciseId
  /** Smart easier steps by slot (the swap itself lives in `swaps`) */
  easier?: Record<string, EasierStep>;
  /** Recent automatic exercise changes, for the Today card */
  smartLog?: SmartEvent[];
  /** Slots where the user undid an automatic step: slot -> the exercise they chose to keep */
  /** Exercises added to a session by hand (e.g. the trainer's picks), by session type */
  extras?: Partial<Record<SessionType, string[]>>;
  /** InBody scans, oldest first */
  inbody?: InBodyScan[];
  declined?: Record<string, string>;
  workouts: WorkoutLog[];
  active: WorkoutLog | null;
  weights: WeightEntry[];
  measures: MeasureEntry[];
  checks: DayCheck[];
  photos: PhotoSet[];
  photoSnooze?: string;          // hide the photo reminder until this date
  proposals: Proposal[];
  reviews: WeeklyReview[];
  chat: ChatMsg[];
  media: 'real' | 'animated' | 'video';
  theme: 'system' | 'light' | 'dark';
  lang: 'en' | 'ar';
  warmupPref: boolean;
  dismissedTips: string[];
  forceDeloadWeek?: number;
  /** Extra sets per muscle from check-ins, valid for one training block */
  setAdj?: { block: number; adj: Partial<Record<Group, number>> };
  /** Today's pre-workout answers */
  readiness?: { date: string; sleep: 1 | 2 | 3; energy: 1 | 2 | 3 };
  /** Joint pain reported after workouts */
  joints?: { date: string; joint: Limitation }[];
  weekOverride?: { weekStart: string; days: number[] };
  /** After a sick/pain skip: the first session back is lighter */
  easyNext?: { reason: SkipReason; from: string };
}
