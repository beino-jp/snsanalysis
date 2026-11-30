# Reach Insight: start here

Before continuing implementation or user guidance, read `docs/RESUME.md` and `docs/DATA-GAPS.md`.
They capture the last verified state, known data gaps, local Mac workflow and next validation steps.
The user is nontechnical: give accurate click-by-click guidance and copyable commands.
Do not repeat paid acquisition or infer that a completed pipeline means usable demographic coverage.
Secrets and real Instagram records belong only in ignored local files; never print or commit them.
The session resumed on 2026-11-27. An offline coverage audit is prepared; inspect the user's aggregate audit results before any new paid calls.

The primary deployment plan is Cloudflare Workers + durable workflow orchestration + Supabase, with NO mandatory VPS contract. Read `docs/CLOUDFLARE-ARCHITECTURE.md` before infrastructure guidance. Docker/VPS files are an optional fallback, not the deployment prerequisite.

Large live analysis must retain the explicit `limits.cpu_ms: 300000` setting and its configuration check. A real 1,009-person run stopped at 523 completed people with `Worker exceeded CPU time limit`. During per-person analysis, persist only changed analysis fields; do not repeatedly serialize immutable profile/acquisition data. Cache only invariant response schemas, never personal payloads. Preserve completed paid intents and resume only an audited unfinished range. A fake-provider completion test is not proof that the deployed CPU budget is sufficient.
