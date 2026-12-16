import { z } from "zod";

export const preferencesSchema = z.object({
  briefing: z.boolean(),
  weekendPause: z.boolean(),
  briefTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  approvalFirst: z.literal(true),
});
export type WorkspacePreferences = z.infer<typeof preferencesSchema>;
export const DEFAULT_PREFERENCES: WorkspacePreferences = { briefing: true, weekendPause: false, briefTime: "08:00", approvalFirst: true };
export const SNOOZE_DURATION_MS = 3 * 24 * 60 * 60 * 1000;
export function snoozeUntil(now: number) { return now + SNOOZE_DURATION_MS; }
export function isSnoozed(until: number | undefined, now: number) { return typeof until === "number" && Number.isFinite(until) && until > now; }
