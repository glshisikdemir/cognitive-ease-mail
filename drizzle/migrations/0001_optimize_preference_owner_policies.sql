ALTER POLICY workspace_preferences_select ON public.workspace_preferences USING (user_id = (select auth.uid()));
ALTER POLICY workspace_preferences_insert ON public.workspace_preferences WITH CHECK (user_id = (select auth.uid()));
ALTER POLICY workspace_preferences_update ON public.workspace_preferences USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
ALTER POLICY client_snoozes_own ON public.client_snoozes USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));