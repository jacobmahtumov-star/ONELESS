export type LifeDomain = "Work" | "Personal" | "Health" | "Home" | "Finance";

export type TaskStatus = "focus" | "inbox" | "scheduled" | "completed" | "dropped";

export type ItemScope = "personal" | "household";

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  domain: LifeDomain;
  status: TaskStatus;
  estimateMinutes: number;
  dueDate?: string;
  scope?: ItemScope;
  assignee?: string;
  createdAt: string;
  completedAt?: string;
}

export interface HabitItem {
  id: string;
  name: string;
  domain: LifeDomain;
  targetPerWeek: number;
  completedDates: string[];
  active: boolean;
  createdAt: string;
}

export type BillingCadence = "monthly" | "yearly";
export type SubscriptionStatus = "active" | "review" | "cancelled";

export interface SubscriptionItem {
  id: string;
  name: string;
  amount: number;
  cadence: BillingCadence;
  nextBillingDate: string;
  domain: LifeDomain;
  status: SubscriptionStatus;
  scope?: ItemScope;
  notes?: string;
}

export interface TimeBlock {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  domain: LifeDomain;
  date: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  domain: LifeDomain;
  pinned: boolean;
  scope?: ItemScope;
  updatedAt: string;
}

export type ReflectionMood = "Calm" | "Focused" | "Tired" | "Overloaded";

export interface DailyReflection {
  id: string;
  date: string;
  mood: ReflectionMood;
  win: string;
  letGo: string;
  note?: string;
}

export type ActiveView =
  | "today"
  | "tasks"
  | "notes"
  | "habits"
  | "subscriptions"
  | "review"
  | "clarity"
  | "platform"
  | "settings";

export type ThemeMode = "system" | "light" | "dark";
export type WeekStart = "monday" | "sunday";
export type StepUnit = "km" | "mi";
export type AppLanguage = "en-GB" | "ru" | "es";

export interface WorkspaceData {
  userName: string;
  language?: AppLanguage;
  dailyFocusLimit: number;
  dailyIntention: string;
  theme: ThemeMode;
  weekStart: WeekStart;
  timezone: string;
  notificationsEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  focusSoundEnabled: boolean;
  stepUnit: StepUnit;
  dailyStepGoal: number;
  stepLogs: Record<string, number>;
  focusMinutesToday: Record<string, number>;
  householdMembers: string[];
  reflections: DailyReflection[];
  tasks: TaskItem[];
  notes: NoteItem[];
  habits: HabitItem[];
  subscriptions: SubscriptionItem[];
  blocks: TimeBlock[];
}

export interface TriageSuggestion {
  title: string;
  domain: LifeDomain;
  estimateMinutes: number;
  reason: string;
}

export interface TriageBlockSuggestion {
  title: string;
  startTime: string;
  endTime: string;
  domain: LifeDomain;
}

export interface TriageDropSuggestion {
  existingId?: string;
  title: string;
  reason: string;
}

export interface TriageBillReviewSuggestion {
  existingId?: string;
  name: string;
  reason: string;
}

export interface TriageResult {
  summary: string;
  suggestedFocus: TriageSuggestion[];
  suggestedBlocks: TriageBlockSuggestion[];
  suggestedDrops: TriageDropSuggestion[];
  suggestedBillReviews: TriageBillReviewSuggestion[];
}

export interface DailyBriefResult {
  headline: string;
  guidance: string;
  topAnchor: string;
  simplificationTip: string;
}

export interface ToastNotice {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}
