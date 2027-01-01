# ISURA UX simplification

- [x] Simplify client explanations with progressive disclosure
- [x] Replace visible Guardian and AI jargon in Drafts, Radar, and Approvals
- [x] Remove threshold configuration burden from Settings
- [x] Verify desktop and mobile flows

# Gmail integration (per-user)

- [x] Provision Gmail App User Connector client
- [x] Server-side connection key storage (encrypted, per user)
- [x] OAuth connect/disconnect flow with popup + code exchange
- [x] Read message metadata in paged batches; full bodies only after scoped approval
- [x] Implement source-grounded Gmail analysis using the Lovable AI Gateway
- [x] Prepare replies only for an explicitly approved review list (no sending in this phase)
- [x] Verify connection start, cancellation, signed-out blocking and approval boundaries in tests and the running app
- [ ] Real Gmail consent and end-to-end inbox analysis — waits on the user connecting Gmail in Settings
- [ ] Individual / bulk Gmail sending — separate reviewed-message approval, outside the current read-and-draft request

# Full app audit (requested Dec 13)

- [x] Audit current pages and feature history; findings in .lovable/reviews/isura-feature-audit.md
- [x] First repairs: build, honest statuses, navigation, shared draft decisions, account preferences and snoozes
- [x] Verify existing screens and persistent actions with a temporary test user
- [ ] Gmail-dependent live client features and sending — separate follow-up after the user authorizes Gmail; current scope is approved reading and drafting
- [ ] Pilot/briefing email delivery — blocked by project email-domain selection
- [ ] Later product work: team/client editing, Radar resolution, full localization and data rights (audit identifies scope; not completed)
