# Mexpol AI 0.2.0

A voice and text assistant for machine records, calculations, manuals and technical drawings. GPT-OSS runs through the configured Groq API. Local Whisper can transcribe speech on the Mac. The app has no machine control interface. All sample data is fictional.

## Start here

The current tested package is the Apple Silicon build. Open Mexpol AI.app in your Applications folder or mount dist/Mexpol-AI-macOS-arm64.dmg and copy the app. Quit older copies before opening the new one. The local pilot is ad hoc signed. Use the existing device PIN for changes. Preserve the recovery code separately.

* **Try a conversation.** Ask “Test”, “Thank you” or “Write a welcome message for the new shift.” Selecting a machine leaves ordinary conversation available. For a lookup the assistant announces its next step. Expand the sources and calculation steps to check the result.
* **Ask by voice.** Click the microphone or press Space outside the text field. The initial setting lets you review the transcript. In Settings → General turn off transcript review to send spoken questions immediately. Use Voice to choose a microphone and local voice, or download offline recognition files. Escape stops playback or a pending task.
* **Try an example.** With the fictional samples loaded, ask “Wie viele U/min für Edelstahl, 12 mm Bohrer, TBA?” and then “Und 10 mm?” The fixture returns 531 rpm and 637 rpm. These are software examples only.
* **Choose Formulas.** The eight calculators cover spindle speed, cutting speed, tool diameter, feed per minute, milling feed, cutting time, feed per revolution and feed per tooth. Standalone calculators use your inputs and omit machine-specific limit checks. Machine drilling queries require a material, operation and diameter.
* **Add manuals.** Go to Menu → Manage machines → Add machine. Choose local text reading or consent to AI extraction. Review any previously copied PDFs and attach the relevant ones. Use Add additional PDF when information is missing. Manually entered values take priority over new proposals. Defer missing values, verify uncertain entries and save. Only saved sources are used for operator chat.
* **Add drawings.** Use Technical drawings to import one or more files, set titles and aliases and select a scope. Ask “Show drawings XY and ZX”. Open a preview to zoom, use the arrows to change sheets and close with X or Escape.

See [Knowledge](docs/KNOWLEDGE.md) for indexing, corrections and source management.

## Configure providers

In Settings → Providers choose Groq, enter a name and a private API key and check the destination before allowing requests. Use the Groq preset URL. Choose openai/gpt-oss-120b or openai/gpt-oss-20b for the agent under Models and roles. Pick a model that supports image input for scans and photos. The voice transcription choice is independent of the assistant model. There is no need to run GPT-OSS locally.

Follow the same flow for additional providers. Use unique names even for two keys from one service. A local designation is a trust decision. Enabling Local-only blocks remote model routes, browser recognition and downloading voice weights. Read [Privacy](docs/PRIVACY.md) before configuring workplace data.

## Development and builds

Use Node.js 24 and npm. From this directory run the following commands.

```sh
npm ci
npm start
npm test
npm run smoke
npm run test:chat
npm run eval
```

* On macOS use npm run pack:mac for the measured Apple Silicon build. The native script needs Xcode command line tools, ditto, plutil, codesign and hdiutil. On Intel use npm run build followed by node packaging/mac.cjs x64.
* On Windows use npm run pack on the native build host for NSIS and portable targets. Install using the NSIS installer or launch the portable executable. The separate packaging/release.cjs cross-build script uses macOS tools, NSIS and 7-Zip.
* On Debian or Ubuntu use npm run pack for a deb and AppImage. Install the deb with apt or give the AppImage execute permission and launch it. Install speech-dispatcher, espeak-ng and libsecret-1-0 for voice output and credential storage. A Secret Service session is required for the OS keyring.
* The existing Windows, Linux and Intel artifacts predate 0.2.0. They have not been revalidated in this update. Keep them separate from the current Mac release.
* Use npm run licenses to regenerate the SBOM and dependency notices. On macOS check the locally generated image with the SHA256SUMS-macOS-arm64.txt file in dist. Production distribution requires a separate signing and release process.

The 0.2.0 Apple Silicon disk image is 162.5 MiB. Electron, Chromium, PDF rendering, the local speech runtime and third-party notices account for much of the size. Whisper weights are separate, about 42 MiB. An isolated sample session measured 428 MiB summed idle process working sets and 865 MiB after the wizard, PDF rendering and sandbox tests. The sum can double-count shared pages. These are measurements from this Mac, not resource limits.

## Testing and extending

The offline machine evaluation uses 109 cases. To test its optional model path, supply GROQ_API_KEY securely in the environment and run npm run eval -- --model gpt-oss-20b or npm run eval -- --model gpt-oss-120b. These commands use the fictional evaluation fixtures and incur provider usage. The model path is called only on turns requiring it. See [Testing](docs/TESTING.md) for the UI, router and speech suites.

To add a tool, declare its schema and example in core/tools.cjs, implement its validated execution, restrict the routes that may call it and add tests and evaluation cases. Keep numerical output grounded in tool results. The intent prompt lives in prompts/intent.md and skill selection in core/conversation.cjs. Formula definitions live in core/formulaCatalog.cjs.

To add a language, translate a complete locale JSON, extend locale validation and the wizard, voice codes, the document extraction labels and speech normalization. Add corresponding unit, intent and multilingual retrieval tests. Rebuild the app to bundle the locale.

## Limits and safeguards

Machine records and chat history are shared within the device account. The PIN limits administrative actions. OCR, interpretation of tables, model routing, speech recognition and translations can fail. The document importer supports readable text and optional OCR. It will leave unsupported values blank. Uploaded drawings are rendered PDF or raster files. Export CAD drawings to one of the supported formats first.

Review [Security](SECURITY.md), [Compliance](docs/COMPLIANCE.md), [Architecture](docs/ARCHITECTURE.md), [Formats](docs/FORMATS.md) and [Decisions](DECISIONS.md). There is no employee monitoring service. Before adding any such feature, obtain jurisdiction-specific employment and privacy review, including employee representative consultation requirements in Germany and Poland.

### Photo follow-ups and Mexpol technical tables

After analyzing a photo, leave its thumbnail active and ask another question by microphone or keyboard. The image is sent again for visual questions. Detach it with ×. For immediate voice submission, turn off transcript review in General settings.

Ask for the full model designation, for example “Wie groß ist die Spindelbohrung der TUB 400?” Built-in published tables for TUS 325, TUB 400 and TUB 600 are static catalog references separate from sample and site records. Confirm the machine variant and options against its manual. Run `node eval/mexpol.cjs` to reproduce the [30 catalog checks](eval/mexpol-results.md).

## Mexpol Builder for macOS

Double-click **Mexpol Builder.app** in the project folder. Keep it next to the launcher folder. After a fresh clone, run `bash launcher/make.sh` using Xcode command line tools. The launcher relies on Git, GitHub CLI authentication and SSH access to the private AMT-Entertainment/mexpol-ai repository.

* **Sync with GitHub** previews changed files, commits all nonignored changes to main and pushes them. It can fast-forward a clean checkout. It stops on conflicting histories. Check the file list for private content before confirming.
* **Build all platforms** syncs the project and builds the current Mac architecture locally with Node.js 24. Builder uploads the DMG to a private release draft. GitHub Actions builds Windows x64 NSIS with an uninstaller and Linux x64 AppImage and Debian packages from the same commit. It verifies the local DMG hash, uploads the other installers and checksums, and publishes the release in the private repository. Each build increments the patch version. A failed build stays in draft and the failed jobs can be retried on GitHub.
* **Download latest release** verifies the published installer checksums and opens the download folder. These private test builds have no publisher certificates or Apple notarization.

## Tools and research

Ordinary messages use chat. Machine questions use local records, manuals and the [demo catalog](docs/catalog.md). The assistant can also use calculations, drawing lookup, sandboxed JavaScript and Groq's [browser search](https://console.groq.com/docs/tool-use/built-in-tools/browser-search). Choose Groq GPT-OSS 120B or 20B. Try “Search the web for the Mexpol Hilden homepage”. A current public question can also trigger search automatically. Only the current message goes into the search request. Keep confidential information out of public searches. Disable web research under Privacy or use local-only mode. Treat the results as public reference material and verify them before use.
