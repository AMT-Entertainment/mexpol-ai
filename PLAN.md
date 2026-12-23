# Mexpol AI build plan

Build a local Electron desktop application with bundled React, Inter and CSS tokens. A sandboxed renderer presents localized controls and subscribes to progress. A narrow preload bridge calls a main-process command dispatcher. It owns the device credential, authorization clock, provider credentials, networking, data and filesystem dialogs. Plain JavaScript modules in core also run under Node tests. Use atomic local JSON snapshots, separate encrypted secrets and content-addressed attachments. Treat model responses and documents as untrusted. Prefer deterministic, sourced calculations and abstain on uncertainty.

## Sequence
Run tests, launch a temporary isolated app, inspect failures and commit at each boundary.
1. Shell, Windows-first CI, languages, visual system and device lock.
2. Providers, encrypted vault, capabilities and role selection.
3. Data, tools, seed, documents and retrieval.
4. Grounded harness, prompts, eval and technical controls.
5. Local speech recognition and synthesis, optional remote transports.
6. Home interactions, phases and feedback.
7. Settings and shortcuts.
8. Profiles, archive transfer, history and recovery.
9. PDF extraction, editing and review.
10. Knowledge curation, corrections and coverage.
11. Missing-data continuation.
12. Photo analysis.
13. Guided setup, accessibility, packaging and documentation.

## Risks and verification
No Windows VM, external provider credentials, signing identity or release destination assumed. Run Windows first in CI. Separate observed local results from pending platform, GPU, hardware and model checks. Exercise authorization below UI, offline/network boundaries, formula cross-checks, invalid input, malicious document text, import round trips and synthetic model streams. Never send real manuals or credentials for tests. Monitor disk during cross packaging. Track uncovered criteria in KNOWN_LIMITATIONS.md.
