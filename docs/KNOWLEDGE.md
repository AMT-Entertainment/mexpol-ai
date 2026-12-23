# Maintain answers

Open Menu → Knowledge and unlock the device. Work from the manual and approved site rules. Remove confidential or personal details before saving review content.

* Answer sheets hold short Markdown rules. The preview is plain text, the same representation seen by the agent. The limit is 800 o200k tokens per sheet. Restore loads an older version for editing. Save to publish it. AI drafts are proposals only.
* Verified questions should include the exact machine, operation, grade, diameter and unit when relevant. Enter one equivalent phrasing per language, a common approved answer, approver, optional review deadline and metadata. Exact normalized variants take precedence. Expired entries cannot supply an approved answer. Use Test question against the currently saved collection.
* Files can be global or scoped. The application stores local originals by content hash, plus page or section text. PDF page numbers refer to file pages. Spreadsheet pages correspond to sheets. Office ingestion reads text and stored cell values, not macros or recalculated formulas. Review OCR, tables and units against the original. File replacement archives the previous revision. Reindex when changing the local embedding model.
* Reviews can contain the question, answer, feedback, evidence and suggested correction. No employee identity is added. An approved correction records a regression in the private data directory under eval/regressions.jsonl. Keep these records private. Test approved corrections replays the saved expectations locally.
* Unanswered topics help identify missing documents. Operators can include personal information in their text, so disable collection where this is inappropriate.
