# Supporting design  -  logical relational model
**Status:** Proposed, not a migration or approved schema. Use one PostgreSQL database; module-owned tables, constraints and public repositories. Add only when implementing dependent slice. No module may write another module's owned records even if a foreign key exists.

| Owner | Proposed tables and key fields | Invariants |
|---|---|---|
| Identity & Access | users(id, username, password_hash, role, enabled, version); sessions(id, user_id, state) | Unique username; exactly three roles; secure session storage |
| Catalog | products(id, barcode, name, price_minor, category, location_id nullable, version) | Unique barcode string; manual category required; CSV category policy pending; Catalog alone changes reference |
| Locations | locations(id, display_name, normalized_key) | Unique normalized key, no fuzzy matching; nullable product FK; explicit atomic unassignment then delete |
| Inventory | stock(product_id, available_qty, version, low_threshold); batches(id, product_id, quantity_received, quantity_remaining, expiry_date, unit_cost_minor); movements(id, product_id, batch_id?, delta, reason, operation_id, actor_id, at) | Quantity nonnegative; per-batch cost/expiry preserved; batch allocation/adjustment policy pending; stock movements idempotent |
| Billing | drafts(id, actor_id, saved_at, version); draft_lines; sales(id, receipt_id, logical_push_id unique, actor_id, payload_hash, sold_at, subtotal, discount, total, offer_snapshot); sale_lines(id, sale_id, product_id, barcode/name/price/qty snapshot); sale_batch_allocations | Saved only explicitly; immutable sale, sale/stock commit together; historical price/offer and cost snapshots; unique receipt |
| Offers | offers(id, type, value, starts_at, ends_at, cancelled_at, version) | start<end; non-cancelled intervals cannot overlap, `[start,end)`; use transactional exclusion or serialized validation |
| CSV Import | import_jobs(id, actor_id, status, preview_version, confirmed_at, lease); import_rows(job_id, row_no, parsed fields, retained, expected_product_id/version, decision, outcome, attempts, reason) | Unique job/row; durable confirmed choices; attempts 1+up to 3 retries; success marker same transaction as mutation |
| Refunds & Returns | refunds(id, sale_id, actor_id, requested, approved, status, external_reference, version); refund_lines(refund_id, sale_line_id, qty); returns(id, sale_line_id, refund_id?, qty, initial_inspection, disposition, manager_id) | Pending/Approved/Refunded/Rejected separate from return disposition; lock sale/lines; cumulative monetary/units cap; restock once |
| Audit | audit_records(id, actor_id, action, subject_type/id, at, previous_json, new_json, correlation_id) | Append-only proposed; same transaction for critical effects; no Cashier read |
| Reporting & Stock Alerts / AI Insights | Derived views/public read models; optional cache only if needed | No authoritative stock or sale writes. Threshold owned by Inventory; explanation generated from actual evidence |

## Transaction sequences
1. Push: authenticate; stable ID check; lock required rows deterministically; verify available stock and server-time offer; write sale/line snapshots, Inventory deduction/movements, audit in same UoW; commit; return receipt. On shortage rollback; retry same ID returns prior result if fingerprint same. On concurrency loser use exact PRD message.
2. Import: confirm immutable job -> bounded worker claims row -> revalidate match -> resolve/create location only if eligible -> Catalog write -> success marker -> commit. Retry unexpected failures up to 3 after initial; failed record reason; no stock writes.
3. Location deletion: validate role/confirmation -> Locations calls Catalog bulk-unassign -> delete own location -> commit. No product deletion; filter clears.
4. Refund: lock original sale/units, validate eligibility and amount -> insert Pending and reservations -> approve/reject under lock -> confirm external completion locally (no monetary transfer). Return disposition separately locks and updates Inventory once.
5. Offer: serialized overlap check/write; server time on calculate/Push; snapshots immutable.

Index unique barcode, normalized location, receipt/logical Push ID; date/time and FK indexes based on actual query need. Migrations versioned, seed synthetic data, backup/restore test. Database constraints supplement server authorization, not replace it.
