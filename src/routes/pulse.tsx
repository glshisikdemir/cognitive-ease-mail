import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronRight,
  FileText,
  UserPlus,
  ExternalLink,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { Sparkline, HealthBadge } from "@/components/app/Sparkline";
import {
  ATTENTION_CLIENTS,
  HEALTHY_CLIENTS,
  totalAtRisk,
  fmtMoney,
  WEEKLY_WINS,
  DRAFTS,
  type Client,
} from "@/lib/mock-data";
import { isSnoozed } from "@/lib/workspace-preferences";
import { useAppSession } from "@/hooks/use-draft-decisions";
import { Button } from "@/components/ui/button";
import { getClientSnoozes, snoozeClient } from "@/lib/workspace-preferences.functions";

export const Route = createFileRoute("/pulse")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Pulse — ISURA" },
      { property: "og:description", content: "A calm daily view of client relationships and replies to review." },
      { title: "Pulse — ISURA" },
      {
        name: "description",
        content: "Your 90-second morning ritual: which accounts need attention and which are healthy.",
      },
    ],
  }),
  component: PulsePage,
});

function PulsePage() {
  const { userId, ready } = useAppSession();
  const queryClient = useQueryClient();
  const loadSnoozes = useServerFn(getClientSnoozes);
  const saveSnooze = useServerFn(snoozeClient);
  const queryKey = ["client-snoozes", userId];
  const snoozes = useQuery({ queryKey, queryFn: () => loadSnoozes(), enabled: ready && Boolean(userId) });
  const snoozed = snoozes.data ?? {};
  const mutation = useMutation({ mutationFn: saveSnooze, onSuccess: (row) => {
    queryClient.setQueryData<Record<string, number>>(queryKey, (previous) => ({ ...previous, [row.clientId]: row.until }));
    toast.success("Account snoozed for 3 days");
  }, onError: () => toast.error("Could not save the snooze. Please try again.") });
  const [nowMs, setNowMs] = useState(0);
  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const [showHealthy, setShowHealthy] = useState(false);

  const attention = useMemo(
    () => ATTENTION_CLIENTS.filter((c) => !isSnoozed(snoozed[c.id], nowMs)).slice(0, 5),
    [snoozed, nowMs],
  );

  const now = new Date();
  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";

  return (
    <AppShell>
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl leading-tight text-foreground sm:text-4xl">
            {greeting} — {attention.length} account{attention.length === 1 ? "" : "s"} need
            attention, {HEALTHY_CLIENTS.length} healthy.
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your 90-second morning ritual. Review, act, move on.
          </p>
        </div>
        <div className="rounded-xl border border-load-high/60 bg-load-high px-4 py-3 text-load-high-foreground">
          <div className="text-[10px] font-medium uppercase tracking-[0.16em] opacity-80">
            Revenue at risk
          </div>
          <div className="mt-1 font-display text-2xl tabular-nums">{fmtMoney(totalAtRisk)}</div>
          <div className="text-[11px] opacity-80">/ month across {ATTENTION_CLIENTS.length} accounts</div>
        </div>
      </header>
      {snoozes.isError && <p role="alert" className="mt-4 text-sm">Saved snoozes could not be loaded. <button onClick={() => void snoozes.refetch()} className="underline">Try again</button></p>}

      {/* Attention cards */}
      {attention.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="mt-8 space-y-3">
          {attention.map((c, i) => (
            <AttentionCard
              key={c.id}
              index={i + 1}
              client={c}
              snoozeDisabled={!ready || Boolean(userId) && (snoozes.isPending || snoozes.isError || mutation.isPending)}
              onSnooze={() => {
                if (!userId) { toast("Sign in to save a 3-day snooze."); return; }
                if (!mutation.isPending && !snoozes.isPending && !snoozes.isError) mutation.mutate({ data: { clientId: c.id } });
              }}
            />
          ))}
        </div>
      )}

      {/* Healthy collapsed */}
      <section className="mt-6">
        <button
          onClick={() => setShowHealthy((v) => !v)}
          className="flex w-full items-center justify-between rounded-xl border border-border/60 bg-surface px-5 py-4 text-left transition-colors hover:border-border-strong"
        >
          <span className="flex items-center gap-2 text-sm font-medium text-foreground">
            <span className="text-load-low-foreground">✓</span>
            {HEALTHY_CLIENTS.length} accounts healthy
          </span>
          {showHealthy ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          )}
        </button>
        {showHealthy && (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {HEALTHY_CLIENTS.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-border/60 bg-surface px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-foreground">{c.name}</div>
                  <div className="text-xs text-muted-foreground">{fmtMoney(c.retainer)}/mo</div>
                </div>
                <div className="flex items-center gap-3">
                  <Sparkline data={c.spark} width={64} height={22} />
                  <HealthBadge health={c.health} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Weekly wins band */}
      <section className="mt-6 rounded-xl border border-border/60 bg-surface-muted px-5 py-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-foreground">
            This week
          </span>
          <span>
            <span className="font-semibold text-foreground tabular-nums">
              {WEEKLY_WINS.draftsSentNoEdits}
            </span>{" "}
            drafts sent without edits
          </span>
          <span className="hidden text-border-strong sm:inline">·</span>
          <span>
            <span className="font-semibold text-foreground tabular-nums">
              {WEEKLY_WINS.coolingCaught}
            </span>{" "}
            cooling accounts caught
          </span>
        </div>
      </section>

      <p className="mt-6 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" />
        Drafts are prepared, never sent without your approval.
      </p>
    </AppShell>
  );
}

function AttentionCard({
  index,
  client,
  onSnooze,
  snoozeDisabled,
}: {
  index: number;
  client: Client;
  onSnooze: () => void;
  snoozeDisabled: boolean;
}) {
  return (
    <article className="rounded-2xl border border-border/70 bg-surface px-6 py-5 transition-colors hover:border-border-strong">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 font-display text-lg text-muted-foreground tabular-nums">
            {String(index).padStart(2, "0")}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-display text-xl text-foreground">{client.name}</h3>
              <HealthBadge health={client.health} />
              <span className="text-xs text-muted-foreground">{fmtMoney(client.retainer)}/mo</span>
            </div>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
              {client.reason}
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">7-day</div>
          <Sparkline data={client.spark} width={104} height={30} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link to="/drafts" search={{ draftId: DRAFTS.find((d) => d.clientId === client.id)?.id }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <FileText className="h-3.5 w-3.5" />
          View draft
        </Link>
        <Button variant="outline" disabled title="Team assignment is not connected yet"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground transition-colors hover:bg-surface-muted"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Assign
        </Button>
        <Link to="/clients/$id" params={{ id: client.id }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground transition-colors hover:bg-surface-muted"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Review account
        </Link>
        <Button variant="ghost"
          disabled={snoozeDisabled}
          onClick={onSnooze}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <Clock className="h-3.5 w-3.5" />
          Snooze 3d
        </Button>
      </div>
    </article>
  );
}

function EmptyState() {
  return (
    <div className="mt-10 rounded-2xl border border-border/70 bg-surface px-7 py-14 text-center">
      <p className="font-display text-2xl text-foreground">All clear</p>
      <p className="mt-2 text-sm text-muted-foreground">
        Your Monday 8:00 briefing is ready.
      </p>
    </div>
  );
}
