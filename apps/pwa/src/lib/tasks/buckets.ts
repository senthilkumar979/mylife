export type TaskBucket = "overdue" | "today" | "upcoming" | "anytime" | "done";

export function taskBucket(dueDate: unknown, completed: boolean, today: string): TaskBucket {
  if (completed) return "done";
  if (typeof dueDate !== "string" || dueDate.length === 0) return "anytime";
  if (dueDate < today) return "overdue";
  if (dueDate === today) return "today";
  return "upcoming";
}

export const taskBucketOrder: TaskBucket[] = ["overdue", "today", "upcoming", "anytime", "done"];

export const taskBucketTitle: Record<TaskBucket, string> = {
  overdue: "Overdue",
  today: "Today",
  upcoming: "Upcoming",
  anytime: "Anytime",
  done: "Done"
};

export const taskBucketTone: Record<TaskBucket, "steel" | "indigo" | "sage" | "fern"> = {
  overdue: "fern",
  today: "steel",
  upcoming: "indigo",
  anytime: "indigo",
  done: "sage"
};
