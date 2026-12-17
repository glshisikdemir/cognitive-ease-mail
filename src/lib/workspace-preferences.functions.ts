import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEFAULT_PREFERENCES, preferencesSchema, snoozeUntil } from "./workspace-preferences";
import { CLIENTS } from "./mock-data";

export const getWorkspacePreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("workspace_preferences")
      .select("briefing,weekend_pause,brief_time,approval_first").eq("user_id", context.userId).maybeSingle();
    if (error) throw new Error("Could not load preferences");
    return data ? preferencesSchema.parse({ briefing: data.briefing, weekendPause: data.weekend_pause, briefTime: data.brief_time, approvalFirst: data.approval_first }) : DEFAULT_PREFERENCES;
  });

export const saveWorkspacePreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => preferencesSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("workspace_preferences").upsert({
      user_id: context.userId, briefing: data.briefing, weekend_pause: data.weekendPause,
      brief_time: data.briefTime, approval_first: true, updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Could not save preferences");
    return data;
  });

export const getClientSnoozes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("client_snoozes")
      .select("client_id,snoozed_until").eq("user_id", context.userId).gt("snoozed_until", new Date().toISOString());
    if (error) throw new Error("Could not load snoozes");
    return Object.fromEntries((data ?? []).map((row) => [row.client_id, Date.parse(row.snoozed_until)]));
  });

export const snoozeClient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ clientId: z.string().min(1).max(120).refine((id) => CLIENTS.some((client) => client.id === id)) }).parse(input))
  .handler(async ({ data, context }) => {
    const until = snoozeUntil(Date.now());
    const { error } = await context.supabase.from("client_snoozes").upsert({ user_id: context.userId, client_id: data.clientId, snoozed_until: new Date(until).toISOString() });
    if (error) throw new Error("Could not save snooze");
    return { clientId: data.clientId, until };
  });