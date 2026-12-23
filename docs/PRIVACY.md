# Device data map

Settings, roles, shortcuts, machine fields, materials, curated answers, corrections, local index, chat transcripts and backups belong in the application's private data directory. Source files including PDFs and knowledge images stay in its attachment store. Device PIN and recovery verifiers are salted hashes. Provider credentials belong in the OS vault or a separately encrypted file. No usage telemetry, employee identifiers, cloud sync or crash uploader. Microphone samples and chat photos should live in memory only. History is shared by users of this OS account. Use separate OS accounts where privacy requires it.

Configured model requests can disclose the question, selected recent context, relevant data, document excerpts or images to the selected host. Optional remote speech recognition discloses audio including bystanders. Choose a trusted on-premises host and local-only mode for confidential data. Check provider retention, processing agreements and transfer safeguards with your data protection officer, especially outside the EU. Protect exports and external backups independently.

## What happens during chat

Short greetings, acknowledgements and direct arithmetic can run locally. For a natural language request the enabled agent model can receive the question, selected UI language and up to three recent questions with short conversational replies. Intent selection is separate from looking up stored equipment information. Technical requests can send a limited set of relevant evidence and selected metadata to a configured provider. Drawing layout can send titles and page numbers. Displaying the drawing rasterizes the original on this device. PDF extraction can send text excerpts and OCR page images to the approved roles. An imported original stays in the local attachment store.

The optional [Xenova Whisper Tiny model](https://huggingface.co/Xenova/whisper-tiny) is listed as Apache-2.0. Downloading its weights connects to Hugging Face. Transcription then runs locally. Browser recognition and provider recognition require separate opt-in. The browser may send audio to its own service. Local-only mode disables them except for an explicitly local transcription provider. A browser recognition failure can fall back to installed offline weights. Microphone samples and chat photo pixels are held in memory. Transcripts and recognized text can enter history.

History defaults to 30 days. Review cases, topic coverage, saved machine documents, import drafts and backups have separate lifetimes. Disable feedback and coverage separately if required. Deleting a record can leave its original for backup restoration. Wiping application data clears the owned storage, including drafts, local backups and downloaded voice files. Manage exported copies, scheduled external backups, provider copies and OS backups separately.

## Photo follow-ups

A photo remains in the current chat view's memory while its thumbnail is active. A spoken or typed visual follow-up can send the same image and up to two recent image exchanges back to the approved vision provider. Use the × next to the thumbnail to detach it. Starting a new chat, switching chats or leaving the chat view also clears active image context. Saved text history does not restore image pixels.
