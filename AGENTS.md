# Project architecture
- Gmail work is implemented through authenticated server functions and a per-user App User Connector; keep credentials encrypted in server-only tables so users never share an inbox.
- Gmail metadata preview and explicit, immutable review scope approval precede full-body reads and AI drafting; neither action authorizes sending or mailbox modification.
- Use the Lovable AI Gateway SDK for new Gmail analysis calls; leave legacy unrelated AI functions unchanged.
