# ADR-007  -  Transaction, security and durable work safeguards
**Status:** Proposed (24 November 2026). **Relates:** ADR-002-005, D02/D04/D05/D08/D10/D11/D12/D15.

## Context and alternatives
A request retry or concurrent write can duplicate a sale, overdraw stock or refund amount, apply an expired offer or duplicate imported records. Client-side checks and eventual reconciliation alone cannot satisfy NFR-02. A distributed queue adds infrastructure; PostgreSQL-backed durable row work is sufficient for one shop.

## Proposed design
- Server-side session with hashed password, role lookup on protected requests, HTTP-only same-site cookie, CSRF protection for mutations and session regeneration after login. Deny by default. No idle timeout introduced contrary to PRD; explicitly terminate sessions at logout/account disable/password reset per approved D02.
- Opaque UoW encapsulates one pooled DB connection and transaction; each module repository uses its own tables only. Lock deterministic product/batch order for sale/adjustment; enforce nonnegative stock and unique sale logical operation ID. A rollback removes every uncommitted effect. Store canonical actor/payload fingerprint; replay returns existing result, mismatch rejects.
- Offers use transactional overlap protection, e.g. PostgreSQL exclusion constraint on non-cancelled `[start,end)` tstzrange, plus serialize schedule mutation with Push finalization if required. Query server time inside transaction after relevant locks; persist applied terms and timestamp. Test with fake clock and actual concurrent requests.
- CSV job stores immutable confirmed choices, actor and version; worker leases from same durable model, rechecks authorization (pending approval), processes each record in an independent transaction with Catalog/Locations calls and success marker. Retry failed record up to three times after initial attempt, no duplicated successful effects, bounded pool/concurrency. Stale match becomes explicit failed/conflict outcome; no silent overwrite.
- Refund requests lock original sale and relevant item accounting; reservations count Pending/Approved/Refunded, rejected releases. Return disposition separately idempotent, restock only on manager confirmation. External transfers never retried automatically.
- Audit uses append-only owned repository and actor from server session. Include previous/new values where applicable; no deletion before policy approval.

## Trade-offs
Locks and explicit transactions reduce throughput during contention but protect money/stock correctness. Durable job state adds persistence but enables safe restart. Validate deadlock handling, last-unit race, replay mismatch, import failure injection, refund caps, role changes and rollback. No raw SQL/connection crosses public module contracts. Detailed business rules await register approval.
