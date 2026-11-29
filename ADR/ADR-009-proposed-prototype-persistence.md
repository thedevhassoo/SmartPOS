# ADR-009 - Prototype persistence deviation

Status: Proposed; requires actual architectural review.

Context: The approved architecture requires PostgreSQL, module-owned data and transactional sale/stock/audit effects. This handoff uses separate collection tables with JSONB payloads and a global transaction lock.

Decision under review: Use the conservative transaction adapter for a prototype, with each action operating on a typed state model. The global lock protects competing operations if all writers use the adapter.

Alternative A: Normalized tables, foreign keys, narrow repositories and shared transaction client, as specified by the approved architecture. Stronger integrity and scalability; more implementation effort.

Alternative B: Current JSONB collection storage and global lock. Simpler atomicity reasoning and dependency-free domain testing; broad reads and lock contention; database constraints and module ownership are weaker.

Consequences: Do not present this prototype as satisfying the full architecture until reviewed. Prefer migration to normalized tables and module-owned repositories for production. Verify PostgreSQL behavior and latency before accepting G3/G5.
