import { Task, TaskPriority, TaskType } from "./types";
import { daysUntil } from "./utils";

const TYPE_WEIGHT: Record<TaskType, number> = {
  exam: 28,
  project: 22,
  assignment: 17,
  lab: 16,
  revision: 12,
  reading: 9,
};

const PRIORITY_BOOST: Record<TaskPriority, number> = {
  critical: 20,
  high: 13,
  medium: 6,
  low: 0,
};

export function computePriority(task: Task): { score: number; rationale: string } {
  if (task.status === "completed") {
    return { score: 0, rationale: "Already completed." };
  }

  const days = daysUntil(task.dueDate);
  const remaining = Math.max(0.25, task.estimatedHours - task.actualHours);

  // Urgency component (0–45)
  let urgency = 0;
  let urgencyNote = "";
  if (days < 0) {
    urgency = 45;
    urgencyNote = `Overdue by ${Math.abs(days)}d`;
  } else if (days === 0) {
    urgency = 42;
    urgencyNote = "Due today";
  } else if (days === 1) {
    urgency = 37;
    urgencyNote = "Due tomorrow";
  } else if (days <= 3) {
    urgency = 30 - (days - 2) * 3;
    urgencyNote = `Due in ${days}d`;
  } else if (days <= 7) {
    urgency = Math.max(12, 24 - (days - 3) * 3);
    urgencyNote = `Due in ${days}d`;
  } else {
    urgency = Math.max(4, 12 - Math.floor((days - 7) / 2));
    urgencyNote = `Due in ${days}d`;
  }

  const typePts = TYPE_WEIGHT[task.type] ?? 12;
  const prioPts = PRIORITY_BOOST[task.priority] ?? 5;
  const difficultyPts = Math.min(10, Math.max(1, task.difficulty) * 2);
  const weightPts = task.weightPercent ? Math.min(10, Math.round(task.weightPercent * 0.35)) : 0;

  // Effort pressure: if remaining hours > available window assuming ~3h/day
  const pressure = days <= 0 ? remaining * 3 : remaining / Math.max(0.75, days);
  const pressurePts = Math.min(12, Math.round(pressure * 4));

  const rawScore = urgency + typePts * 0.65 + prioPts * 0.6 + difficultyPts + weightPts + pressurePts;
  const score = Math.min(100, Math.max(5, Math.round(rawScore)));

  const reasons: string[] = [urgencyNote];
  if (task.type === "exam") reasons.push("high-stakes exam");
  else if (task.type === "project") reasons.push("multi-part project");
  if (pressure >= 1.8) reasons.push(`${remaining.toFixed(1)}h left in tight window`);
  if (task.weightPercent && task.weightPercent >= 15) reasons.push(`${task.weightPercent}% grade weight`);
  if (task.difficulty >= 4) reasons.push("high difficulty");

  return {
    score,
    rationale: reasons.slice(0, 3).join(" · "),
  };
}

export function scoreAllTasks(tasks: Task[]): Task[] {
  return tasks.map((task) => {
    const { score, rationale } = computePriority(task);
    return {
      ...task,
      aiPriorityScore: score,
      aiRationale: rationale,
    };
  });
}
