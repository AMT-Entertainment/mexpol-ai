# Maintain answers

Open Menu → Knowledge and unlock the device. Work from the manual and approved site rules. Remove confidential or personal details before saving review content.

* Answer sheets hold short Markdown rules. The preview is plain text, the same representation seen by the agent. The limit is 800 o200k tokens per sheet. Restore loads an older version for editing. Save to publish it. AI drafts are proposals only.
* Verified questions should include the exact machine, operation, grade, diameter and unit when relevant. Enter one equivalent phrasing per language, a common approved answer, approver, optional review deadline and metadata. Exact normalized variants take precedence. Expired entries cannot supply an approved answer. Use Test question against the currently saved collection.
* Files can be global or scoped. The application stores local originals by content hash, plus page or section text. PDF page numbers refer to file pages. Spreadsheet pages correspond to sheets. Office ingestion reads text and stored cell values, not macros or recalculated formulas. Review OCR, tables and units against the original. File replacement archives the previous revision. Reindex when changing the local embedding model.
* Reviews can contain the question, answer, feedback, evidence and suggested correction. No employee identity is added. An approved correction records a regression in the private data directory under eval/regressions.jsonl. Keep these records private. Test approved corrections replays the saved expectations locally.
* Unanswered topics help identify missing documents. Operators can include personal information in their text, so disable collection where this is inappropriate.

## Add a machine from multiple manuals

Open Menu → Manage machines → Add machine. Enter a name distinct from sample data. Select PDFs or preview and attach a previously copied file. Local text reading works without an AI service for readable pages. AI extraction can also propose table values and request OCR for scans after provider confirmation.

When the missing-fields dialog appears, choose Add additional PDF, review the fields or defer missing items. Confirm uncertain proposals against the cited page. Save the machine to make the attached text searchable. Reopen the editor to add a supplement later. A stored PDF can answer a question even when it supplies no structured limit. An unverified passage cannot silently become a numeric machine setting.

## Drawing library

Open Technical drawings. Add one or several PDFs, PNGs, JPEGs or WebP files. Set a clear identifier and optional comma-separated aliases, choose a machine or Global and save. Ask “Show drawing XY” or “Show drawings XY and ZX”. Select the preview, use Left and Right or the on-screen arrows, and close with X or Escape. Include source files when exporting drawings. A drawing is an image reference. Import instructions separately as searchable text.
