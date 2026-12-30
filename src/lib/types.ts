export type TaskType =
  | "assignment"
  | "exam"
  | "project"
  | "reading"
  | "lab"
  | "revision";

export type TaskPriority = "low" | "medium" | "high" | "critical";
export type TaskStatus = "todo" | "in_progress" | "completed";
export type SessionMode = "focus" | "short_break" | "long_break";
export type AiEngine = "gemini" | "local";

export interface Subject {
  id: string;
  name: string;
  code: string;
  color: string;
  credits: number;
  instructor?: string;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  subjectId: string;
  type: TaskType;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string; // YYYY-MM-DD
  estimatedHours: number;
  actualHours: number;
  difficulty: number; // 1 to 5
  weightPercent?: number;
  notes: string;
  subtasks: Subtask[];
  aiPriorityScore?: number;
  aiRationale?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyBlock {
  id: string;
  taskId: string;
  subjectId: string;
  title: string;
  type: TaskType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  durationMinutes: number;
  completed: boolean;
  focusTip: string;
}

export interface StudyPlan {
  id: string;
  generatedAt: string;
  engine: AiEngine;
  model?: string;
  summary: string;
  warnings: string[];
  totalPlannedHours: number;
  daysAhead: number;
  dailyHours: number;
  weekendHours: number;
  startHour: number;
  blocks: StudyBlock[];
}

export interface StudySession {
  id: string;
  taskId?: string;
  subjectId?: string;
  title: string;
  durationMinutes: number;
  mode: SessionMode;
  completedAt: string; // ISO
  notes?: string;
}

export interface Preferences {
  studentName: string;
  semester: string;
  dailyStudyHours: number;
  weekendStudyHours: number;
  preferredStartHour: number; // 0-23
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  breakBetweenBlocksMinutes: number;
}

export interface DatabaseState {
  subjects: Subject[];
  tasks: Task[];
  plan: StudyPlan | null;
  sessions: StudySession[];
  preferences: Preferences;
}

export interface PlanOptions {
  daysAhead?: number;
  dailyHours?: number;
  weekendHours?: number;
  startHour?: number;
  breakMinutes?: number;
  focusGoal?: string;
}

export interface TaskEstimateResult {
  estimatedHours: number;
  difficulty: number;
  priority: TaskPriority;
  suggestedSubtasks: string[];
  rationale: string;
  engine: AiEngine;
}

export interface CoachResponse {
  answer: string;
  recommendations: string[];
  engine: AiEngine;
  model?: string;
}
