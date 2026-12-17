import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getDraftStates, saveDraftState, type DraftStateDTO, type DraftStatus } from "@/lib/draft-states.functions";

const SessionContext = createContext<{ userId: string | null; ready: boolean }>({ userId: null, ready: false });

export function AppSessionProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) { setUserId(session?.user.id ?? null); setReady(true); }
    });
    supabase.auth.getSession().then(({ data: session }) => {
      if (active) { setUserId(session.session?.user.id ?? null); setReady(true); }
    }).catch(() => { if (active) setReady(true); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  return createElement(SessionContext.Provider, { value: { userId, ready } }, children);
}

export function useAppSession() { return useContext(SessionContext); }

export function useDraftDecisions() {
  const { userId, ready } = useAppSession();
  const client = useQueryClient();
  const load = useServerFn(getDraftStates);
  const save = useServerFn(saveDraftState);
  const key = ["draft-states", userId];
  const query = useQuery({ queryKey: key, queryFn: () => load(), enabled: ready && Boolean(userId) });
  const mutation = useMutation({
    mutationFn: (input: { draftId: string; status: DraftStatus; editedBody: string | null }) => save({ data: input }),
    onSuccess: (row) => {
      client.setQueryData<DraftStateDTO[]>(key, (previous) => [...(previous ?? []).filter((item) => item.draftId !== row.draftId), row]);
    },
    onError: () => toast.error("Could not save — please try again."),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  return { userId, ready, rows: query.data ?? [], loading: !ready || (Boolean(userId) && query.isPending), error: query.isError, retry: query.refetch, mutation };
}
