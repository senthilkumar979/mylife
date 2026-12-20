import { z } from "zod";

export const taskSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  tags: z.array(z.string()).default([]),
  recurrence: z.enum(["none", "daily", "weekly", "custom"]).default("none"),
  isCompleted: z.boolean().default(false)
});

export const routineSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().max(240).optional(),
  recurrence: z.enum(["daily", "weekly", "custom"]).default("daily"),
  weekdays: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  archived: z.boolean().default(false)
});

export const captureSchema = z.object({
  content: z.string().min(1).max(2000),
  status: z.enum(["inbox", "processed", "archived"]).default("inbox"),
  type: z.enum(["idea", "thought", "quote", "task", "bookNote"]).default("idea")
});

export const milestoneSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(400).optional(),
  targetDate: z.string().nullable().optional(),
  progress: z.number().min(0).default(0),
  target: z.number().min(0).optional(),
  status: z.enum(["active", "done", "paused"]).default("active")
});

export const bookSchema = z.object({
  title: z.string().min(1).max(160),
  author: z.string().max(120).optional(),
  totalPages: z.number().int().min(0).optional(),
  currentPage: z.number().int().min(0).default(0),
  status: z.enum(["planned", "reading", "finished"]).default("planned")
});

export const transactionSchema = z.object({
  type: z.enum(["income", "expense"]),
  amountMinor: z.number().int().positive(),
  currency: z.enum(["EUR", "INR"]),
  categoryId: z.string().optional(),
  occurredOn: z.string(),
  description: z.string().max(200).optional(),
  recurring: z.boolean().default(false)
});
