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

export interface SleepLogEntry {
  hours: number;
  quality: 1 | 2 | 3 | 4 | 5;
  bedTime?: string;
  wakeTime?: string;
}

export interface MedicationReminder {
  id: string;
  name: string;
  dosage: string;
  time: string;
  takenDates: string[];
}

export interface HealthAppointment {
  id: string;
  title: string;
  date: string;
  time: string;
  notes?: string;
}

export interface WellnessJournalEntry {
  id: string;
  date: string;
  energy: 1 | 2 | 3 | 4 | 5;
  mood: string;
  note: string;
}

export interface WellnessData {
  hydrationGoalMl: number;
  hydrationLogs: Record<string, number>;
  sleepLogs: Record<string, SleepLogEntry>;
  medications: MedicationReminder[];
  appointments: HealthAppointment[];
  journal: WellnessJournalEntry[];
}

export type AutomationTrigger = "morning" | "midday" | "evening" | "weekly";
export type AutomationActionType =
  | "focus_cap_guard"
  | "hydration_check"
  | "bill_renewal_scan"
  | "evening_reflection"
  | "weekly_reset"
  | "custom_nl";

export interface AutomationRunLog {
  at: string;
  summary: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  description: string;
  trigger: AutomationTrigger;
  actionType: AutomationActionType;
  enabled: boolean;
  conditionText?: string;
  steps?: string[];
  requiresApproval?: boolean;
  lastRunAt?: string;
  lastSummary?: string;
  history?: AutomationRunLog[];
}

export type ProjectStatus = "active" | "stalled" | "completed";

export interface ProjectItem {
  id: string;
  title: string;
  goal: string;
  domain: LifeDomain;
  status: ProjectStatus;
  deadline?: string;
  blocker?: string;
  assignee?: string;
  progressPct: number;
  createdAt: string;
}

export type FlashcardLevel = "Beginner" | "Intermediate" | "Deep";

export interface FlashcardItem {
  id: string;
  topic: string;
  level: FlashcardLevel;
  question: string;
  answer: string;
  confidence: 1 | 2 | 3;
  createdAt: string;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string;
}

export type TextScale = "normal" | "large" | "xl";

export interface MemoryNote {
  id: string;
  text: string;
  category: "Preference" | "Goal" | "Context" | "Constraint";
  pinned: boolean;
  createdAt: string;
}

export interface LifeMilestone {
  id: string;
  date: string;
  title: string;
  domain: LifeDomain;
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
export type AppLanguage =
  | "en-GB"
  | "az"
  | "tr"
  | "es"
  | "fr"
  | "de"
  | "ar"
  | "ru"
  | "zh"
  | "ja"
  | "ko"
  | "pt"
  | "it";

export type StudioMode =
  | "chat"
  | "research"
  | "comms"
  | "reality_solver"
  | "future_sim"
  | "knowledge_map"
  | "learning_lab"
  | "triage";

export type AiVoiceName = "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";

export interface VoicePreferences {
  voiceName: AiVoiceName;
  speechRate: number;
  autoSpeak: boolean;
  useCloudTts: boolean;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface WorkspaceData {
  userName: string;
  language?: AppLanguage;
  onboardingCompleted?: boolean;
  proactiveIntelligenceEnabled?: boolean;
  textScale?: TextScale;
  highContrast?: boolean;
  simplifiedMode?: boolean;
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
  projects?: ProjectItem[];
  notes: NoteItem[];
  habits: HabitItem[];
  subscriptions: SubscriptionItem[];
  monthlyBudgetLimit?: number;
  savingsGoals?: SavingsGoal[];
  flashcards?: FlashcardItem[];
  blocks: TimeBlock[];
  wellness?: WellnessData;
  automations?: AutomationRule[];
  memoryNotes?: MemoryNote[];
  milestones?: LifeMilestone[];
  voicePreferences?: VoicePreferences;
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

export interface AiActionProposal {
  id: string;
  type:
    | "add_task"
    | "add_block"
    | "save_note"
    | "log_hydration"
    | "add_habit"
    | "save_memory"
    | "create_automation"
    | "add_milestone";
  label: string;
  detail: string;
  payload: Record<string, unknown>;
}

export interface DiagramNodeSpec {
  id: string;
  label: string;
  group: "core" | "cause" | "option" | "action" | "risk";
  detail?: string;
}

export interface DiagramEdgeSpec {
  from: string;
  to: string;
  relation?: string;
}

export interface DiagramAnalysisResult {
  title: string;
  summary: string;
  nodes: DiagramNodeSpec[];
  edges: DiagramEdgeSpec[];
  takeaways: string[];
}

export interface ChatAttachment {
  name: string;
  mimeType: string;
  kind: "image" | "document";
  base64Data?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface ToastNotice {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}
