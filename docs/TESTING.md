# Verification guide

## 0.2 Apple Silicon pilot

Run npm test, npm run eval, npm run smoke and npm run test:chat from the workspace. Each UI suite creates a separate store. Never run destructive tests against a production data folder.

* Unit and integration tests cover the access boundary, provider errors, speech options, formulas, retrieval, model intent selection, scoped drawings, injected text, import recovery, attachments and review regressions.
* The offline evaluation calls the deterministic machine answer path directly. Its 109 cases include 27 retrieval cases. It does not measure live intent accuracy. The two historical Groq reports are from the preceding machine harness and each records five live turns.
* The German smoke suite covers setup, typed questions, PIN entry, keyboard shortcuts, the knowledge editor, missing-field continuation and photo cropping. The chat suite covers dark appearance, casual replies, formula input, drawing placement, keyboard navigation, multi-PDF import, protected manual values and searching saved text.
* For a packaged build, run node test/packaged.cjs. Set MEXPOL_BINARY to the absolute path of the executable for node test/conversations.cjs and node test/whisper.cjs. The voice fixture directory specified by MEXPOL_VOICE_TEST must contain the pinned whisper directory and a fixture.wav saying “maximum”. The test injects synthetic microphone data. Check speaker, microphone, OS consent, background noise and transcription of local vocabulary with the operator before deployment.

| Platform | Scope |
|---|---|
| macOS Apple Silicon | Current target. Run the above suites and verify the app signature and disk image. |
| Intel macOS | Earlier build only. Current changes unverified. |
| Windows 10 and 11 | Current testing deferred by the owner. |
| Ubuntu 22.04 and 24.04, Debian 12 | Current changes unverified. |

For a future desktop release check native installation and updates, two providers with different credentials, model switching, local voice and fallback, shortcuts, export with and without sources, import into a separate account, PDF extraction and recovery, camera permissions, accessibility and deletion. Repeat with egress monitoring on a controlled network for local-only deployments. The endpoint guard tests alone do not establish network isolation.

## Results for the 0.2.0 Mac package

All 37 automated tests and all 109 offline machine cases passed, including retrieval of the expected passage in the top five for 27 of 27 retrieval cases. The German development smoke test passed. The packaged wizard, PDF, QuickJS, conversational chat, formula editor, two-drawing viewer, second-PDF attachment, linked-document search and synthetic speech tests passed. The image checksum and installed ad hoc signature verified.

A separate live Groq 120B exercise used only fictional examples. Extended thanks, a joke mentioning a machine, a CNC explanation and a farewell returned chat responses without data tools. The machine queries used recorded limits, drilling data and a follow-up diameter. Arithmetic and a feed calculation used calculation tools. A later live extraction attempt stopped at a Keychain access prompt. Document extraction and multilingual grounding were exercised with local fixtures and a test endpoint. A physical workshop microphone, real machine values and production signing remain outside these tests.
