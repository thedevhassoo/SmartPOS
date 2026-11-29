# ADR-008  -  Local explainable recommendation method
**Status:** Proposed (24 November 2026). **Relates:** FR-07-FR-10, OQ-09/17-23/43, D14/D17.

## Context
The POS must give evidence-based advice and express uncertainty on a LAN without requiring external AI, fabricating data or blocking checkout. No approved AI model or algorithm exists in D3.

## Alternatives
1. Local statistical/rule-based decision support: transparent, reproducible, low operational overhead, limited sophistication.
2. Hosted LLM: natural language, but connectivity, privacy, cost and unsupported claims risk; not necessary for LAN and requires explicit provider approval.
3. Local trained model: no external service, but data volume/training and model evaluation likely impractical by deadline.

## Proposed decision
Use deterministic local descriptive statistics and bounded heuristic recommendations, explicitly label as explainable rule-based/statistical insights (not a trained ML/LLM). Confirm with client/instructor that this satisfies the intended AI feature; if not, approve a revised algorithm/ADR before S20. On at least 14 complete days of reliable coverage and at least one sale in comparison history, compare units over two 7-day periods. Suggested threshold = ceil(mean daily units over last 7 complete days x 3 days), where 3 is a proposed fixed coverage horizon, not a purchasing quantity. Example: 14 units/7 days -> 6 suggested units. Display source period, units, stock, formula, coverage assumption and uncertainty; no unsupported seasonal or causal claims. If evidence inadequate, display available facts and Insufficient Data, do not issue a threshold. Example trend thresholds proposed: rising >20%, falling <-20%, otherwise stable when previous period >0; zero baseline treated as insufficient for percentage change. Do not silently categorize demand or invent profit when costs missing. Manual low threshold remains authoritative until explicit Owner/Manager acceptance via Inventory/Reporting owning port. No external provider, stock/sale mutation or automatic order. Read-only analytics failure cannot block Push.

## Verification and trade-off
Use reproducible fixtures for exact suggested threshold, insufficient history, zero baseline, no costs, role deny, explicit accept and checkout unaffected. Record evaluated correctness and limitations, not a claim of predictive accuracy. More sophisticated AI may improve predictive power at larger scale but adds data/privacy and validation requirements.
