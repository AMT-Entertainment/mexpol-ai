# Security policy

The current 0.2.x pilot is the maintenance target. Report issues privately to the deploying organization's IT security lead or directly to the repository maintainer through an existing private channel. Include the build, platform, impact and a minimal reproduction with dummy data. Do not send real manuals, keys, vault files, PINs or identifying transcripts.

Treat each OS account as a trust boundary. The app PIN gates administration. Anyone with OS file access can still copy local records. Protect the account and backups using OS access control and disk encryption. The credential vault uses a keyring secret or a separate passphrase. API secrets must never enter source control. Rotate exposed credentials at the provider. Credentials included in an export require a separate passphrase.

The renderer runs with the Chromium sandbox, context isolation, a content policy and a narrow preload bridge. The main process checks the invoking frame, permissions and command arguments. Keep Electron current and review its [security checklist](https://www.electronjs.org/docs/latest/tutorial/security) on upgrades. Only designate trusted endpoints as local. Review imported documents, archives and extracted settings. Treat model responses as untrusted.

Updates are manual. Test dependency fixes against a disposable store, run the regression suite, rebuild the package and verify its integrity. The Apple Silicon pilot uses ad hoc signing. A production release needs publisher signing, notarization, a trusted update channel, a supported-version schedule and an incident reporting process.
