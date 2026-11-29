# Supporting design  -  proposed API contracts
**Status:** AI-generated draft, not implemented. Confirm decisions in register before relying on contracts. REST under `/api`; JSON except CSV upload. Server session and CSRF for mutations; actor/role never trusted from body. Standard error shape `{ code, message, fieldErrors?, requestId }`; suggested 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict (stock, stale, duplicate, overlap, replay mismatch), 500 sanitized error. Use pagination for lists/import preview. Identifiers opaque; money exact integer minor units/decimal strings (D07); server timestamps ISO UTC displayed PKT. No technical layer-only slice.

| Slice | Proposed endpoint(s) | Owner / contract |
|---|---|---|
| S01 | POST /auth/login; GET /auth/me; POST /auth/logout | Identity & Access; server actor/session |
| S02 | GET/POST /users; PATCH /users/:id; POST /users/:id/reset-password | Identity & Access; Owner only |
| S03 | GET /products/search?barcode=... or name=...; POST /products; PATCH /products/:id | Catalog; authorized lookup via product-search composer; audit price |
| S04 | GET /inventory/:productId; POST /inventory/:productId/batches | Inventory; qty, expiry, unit cost |
| S05 | GET/POST /locations; PATCH /locations/:id; PUT /products/:id/location | Locations + Catalog public port; assignment nullable; Cashier sees only lookup location |
| S06 | GET /products?locationId=...; DELETE /locations/:id (explicit confirmation) | Management-only filter; Locations coordinates Catalog unassign |
| S07 | POST /imports (multipart CSV); GET /imports/:id; POST /imports/:id/cancel | CSV Import; stage/preview, no catalog writes |
| S08 | PUT /imports/:id/duplicates/:group; PUT /imports/:id/rows/:row/decision | CSV Import; retained row and Replace/Skip, version check |
| S09 | POST /drafts/calculate; POST /drafts; PUT /drafts/:id; GET /drafts/:id | Billing; calculate no persistence, explicit Save only, resume policy pending |
| S10 | POST /inventory/:productId/adjustments | Inventory; physical count, chosen adjustment, version/reason, audit |
| S11 | GET/POST /offers; PATCH /offers/:id; POST /offers/:id/cancel | Offers; authoritative status and overlap protection |
| S12 | Extend /drafts/calculate | Billing calls Offers activeAt(serverInstant); no client discount authority |
| S13 | POST /sales/push; GET /sales/:receiptId; GET /transactions; GET /audit | Billing Push, transaction-history composer reads; audit owned read; role-specific history pending |
| S14 | POST /imports/:id/confirm; GET /imports/:id/outcomes | CSV Import; immutable version and choices; 202 accepted job, durable status |
| S15 | POST /refunds; GET /sales/:receiptId/refundable | Refunds & Returns; Cashier narrow lookup, original sale linkage, reserved amount/units |
| S16 | GET /reports/sales?from=...&to=...; GET /reports/products | Reporting & Stock Alerts; approved metrics from public read ports |
| S17 | GET /refunds; POST /refunds/:id/approve; POST /refunds/:id/reject; POST /refunds/:id/complete | Refunds & Returns; manager decisions, external confirmation, audit |
| S18 | POST /returns; POST /returns/:id/disposition | Refunds & Returns -> Inventory port; pending/resellable decision separate |
| S19 | GET /alerts; PUT /inventory/:productId/threshold | Reporting/Inventory; manual threshold, actual facts |
| S20 | GET /insights; POST /insights/:id/accept-threshold | AI Insights advisory; authorized Inventory threshold command only |

## Important payload contracts (proposed)
- Calculate: `{items:[{productId,quantity}]}` -> server-computed `{lines,subtotal,offer,discount,total,calculatedAt}`. Save is a distinct explicit call. Do not write sales/stock.
- Push: `{logicalPushId,draftId?,items:[{productId,quantity}]}` with stable ID across network retries. Server validates actor, canonical payload, authoritative price/offer/stock; no payment flag required. Respond with sale/receipt snapshot or conflict. A paid sale is not a background job. If changed price/offer alters paid amount, approve cashier reconciliation policy before Push rather than silently accepting a mismatch (additional D08 clarification).
- Import confirm: `{previewVersion,confirmed:true}`; server reads staged immutable decisions and actor; no client roles; only confirmed worker scope; row outcomes distinguish new/replaced/skipped/rejected/failed.
- Refund: `{receiptId,items:[{saleLineId,quantity}],requestedAmount}`; server validates remaining refundable amount and unit reservations. Approve may reduce amount per approved rules. Complete includes external reference (not a payment action).
- Offer: `{type, value, startsAt, endsAt}`; start included/end excluded, store-wide; server rejects overlap and invalid intervals.

## Public module contracts
Billing coordinates Catalog reads, Offers effective terms, Inventory deduction, Audit append in one opaque UoW. Locations coordinates Catalog bulk unassign; CSV Import coordinates Catalog and Locations row mutation + own success marker. Refunds & Returns coordinates Inventory restock and Audit. Only owning repository writes; reports and AI use public read models, audit never calls its writers. No raw SQL handles in public signatures. Refer architecture section 6.2 for authoritative direction. Add minimal interfaces as slices need them, not generic service bus.
