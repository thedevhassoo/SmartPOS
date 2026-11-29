# Source implementation map

- API: POST /api/<action> with JSON, X-SmartPOS: 1 and a server session cookie; GET /api/health. Routes are discovered from server/slices/*.routes.ts. Role allowlists are enforced in server/core/registry.ts. This route contract differs from any REST paths in older supporting artefacts; reconcile before acceptance.
- Data: server/core/model.ts defines entities; server/core/postgres.ts serializes transactions and persists collection rows to JSONB tables. Monetary values are integer minor units. See ADR-009 for the material prototype deviation.
- UI: client/src/main.tsx discovers slice pages; shared MUI theme, orange and navy colors, sidebar and header; S09 checkout uses dedicated barcode input and Enter handling.
- Worker: server/core/import-worker.ts handles confirmed import rows using independent transactions.
- Tests: tests/S*.test.ts cover representative domain behavior. tests/http.spec.ts and tests/e2e/checkout.spec.ts are provided for local execution.
- Preserve existing approved PRD/architecture/AGENTS/ADRs and reconcile these implementation differences rather than claiming the old designs were fully realized.
