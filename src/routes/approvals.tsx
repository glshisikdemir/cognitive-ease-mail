import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { toast } from "sonner";
import { Check, X, FileText, Radar as RadarIcon, ShieldCheck, ExternalLink } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { HealthBadge } from "@/components/app/Sparkline";
import { GuardianBadge } from "@/components/app/GuardianBadge";
import { buildApprovalQueue } from "@/lib/approvals";
import { clientById, fmtMoney } from "@/lib/mock-data";
import { useDraftDecisions } from "@/hooks/use-draft-decisions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/approvals")({
  head: () => ({
    meta: [
      { title: "Approval Queue — ISURA" },
      {
        name: "description",
        content:
          "Replies and client actions waiting for your review, oldest first.",
      },
      { property: "og:title", content: "Approval Queue — ISURA" },
      {
        property: "og:description",
        content: "Review replies and client actions that need your judgement.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ApprovalsPage,
});

function ApprovalsPage() {
  const queue = useMemo(() => buildApprovalQueue(), []);
  const { userId, ready, rows, loading, error, retry, mutation } = useDraftDecisions();
  const stateKey = (item: (typeof queue)[number]) => item.source === "draft" ? item.id.slice(6) : item.id;
  const resolved = Object.fromEntries(queue.map((item) => [item.id, rows.find((r) => r.draftId === stateKey(item))?.status ?? "pending"]));
  const openItems = queue.filter((i) => resolved[i.id] === "pending");
  if (!ready || loading) return <AppShell><p>Loading saved decisions…</p></AppShell>;
  if (!userId) return <AppShell><h1 className="font-display text-3xl">Approval Queue</h1><p className="mt-3">Sign in to review and save your decisions.</p><Button asChild className="mt-4"><Link to="/login">Sign in</Link></Button></AppShell>;
  if (error) return <AppShell><p role="alert">Saved decisions could not be loaded.</p><Button onClick={() => void retry()}>Try again</Button></AppShell>;

  return (
    <AppShell>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl leading-tight text-foreground sm:text-4xl">
            Approval Queue
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {openItems.length === 0
              ? "Nothing needs your approval right now."
              : `${openItems.length} ${openItems.length === 1 ? "decision is" : "decisions are"} waiting for your call, oldest first.`}
          </p>
        </div>
      </header>
      <p className="mt-2 text-xs text-muted-foreground">Example client conversations. Saving an approval does not send an email.</p>

      {openItems.length === 0 ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/70 bg-surface px-6 py-16 text-center">
          <ShieldCheck className="h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium text-foreground">You're all caught up.</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            ISURA only pauses items that genuinely need your judgement.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {queue.map((item) => {
            const client = clientById(item.clientId);
            const res = resolved[item.id] === "pending" ? undefined : resolved[item.id];
            const SourceIcon = item.source === "draft" ? FileText : RadarIcon;
            return (
              <article
                key={item.id}
                className={`rounded-2xl border px-5 py-4 transition-colors ${
                  res
                    ? "border-border/50 bg-surface-muted/50 opacity-70"
                    : "border-border/70 bg-surface hover:border-border-strong"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                        <SourceIcon className="h-3 w-3" />
                        {item.source === "draft" ? "Draft" : "Radar"}
                      </span>
                      <Link
                        to="/clients/$id"
                        params={{ id: item.clientId }}
                        className="font-display text-lg text-foreground hover:underline"
                      >
                        {item.clientName}
                      </Link>
                      {client && <HealthBadge health={client.health} />}
                       <GuardianBadge gate={item.gate} />
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-foreground">{item.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                      {item.summary}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.person} · {fmtMoney(item.retainer)}/mo
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                      Waiting
                    </div>
                    <div className="font-display text-xl tabular-nums text-foreground">
                      {item.waiting}
                    </div>
                  </div>
                </div>

                {res ? (
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                     {res === "approved" ? "Approval saved. No email was sent." : "Declined."}{" "}
                    <Button variant="link" size="sm" disabled={mutation.isPending}
                      onClick={() => mutation.mutate({ draftId: stateKey(item), status: "pending", editedBody: rows.find((r) => r.draftId === stateKey(item))?.editedBody ?? null })}
                      className="text-primary hover:underline"
                    >
                      Undo
                    </Button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm"
                      disabled={!item.gate.canExecute || mutation.isPending}
                      onClick={() => {
                        mutation.mutate({ draftId: stateKey(item), status: "approved", editedBody: rows.find((r) => r.draftId === stateKey(item))?.editedBody ?? null }, { onSuccess: () => toast.success("Approval saved. No email was sent.") });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {item.gate.canExecute ? "Save approval" : "You must send this"}
                    </Button>
                    <Link
                      to={item.source === "draft" ? "/drafts" : "/radar"}
                      search={item.source === "draft" ? { draftId: stateKey(item) } : {}}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-foreground transition-colors hover:bg-surface-muted"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Review
                    </Link>
                    <Button variant="ghost" size="sm" disabled={mutation.isPending}
                      onClick={() => {
                        mutation.mutate({ draftId: stateKey(item), status: "dismissed", editedBody: rows.find((r) => r.draftId === stateKey(item))?.editedBody ?? null }, { onSuccess: () => toast.success("Decision saved") });
                      }}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                      Decline
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <p className="mt-6 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" />
         Routine work stays quiet. Only meaningful decisions appear here.
      </p>
    </AppShell>
  );
}
