# How an answer travels

1. Electron serves a bundled renderer. The preload bridge exposes command invocation and progress subscriptions. The main process validates the calling frame. A Store command requires a live, main-process PIN session unless explicitly public. The renderer never receives the vault during ordinary operation.
2. Profile configuration points to providers by UUID and models by provider plus ID. An API request checks consent, host, local-only mode and exact credential binding before network I/O. URL redirects fail closed.
3. Normalization maps spoken units and multilingual names. Ambiguity produces a clarification. Exact approved questions take precedence. Structured lookups, dimensional calculations and local retrieval work without a provider. The model handles unresolved language through narrow tool calls. Structured results remain authoritative. The critic can reduce confidence.
4. Evidence comes from the current machine, global and scoped sheets, approved examples and document chunks. Page chunks are scored with BM25 and optionally cosine similarity against local vectors. Retrieval filters scope before scoring. Document-derived answers show source excerpts. Treat quoted text as untrusted.
5. The calculator parses a restricted grammar, then checks with decimal stack evaluation. RPM uses a separately parsed equivalent formula. QuickJS is isolated inside a disposable worker without host bindings, with wall-clock, heap, stack and output limits.
6. The renderer shows real progress, answers, source labels, warnings and operator controls. Raw reasoning is excluded. No machine interfaces are present.

## Progress events
The event union is documented in core/events.d.ts. Phases indicate work performed, never internal chain-of-thought.
