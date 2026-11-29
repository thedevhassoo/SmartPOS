# Supporting design  -  UI and interaction guide
**Status:** Proposed wireflow, not implemented. MUI components for accessible dialogs/forms/tables; Tailwind for layout; Lucide icons paired with text; restrained motion and reduced-motion support; readable contrast, keyboard barcode focus and clear error/empty/loading states. Use PKT and approved currency display. Never rely on hidden UI for permissions.

| Screen | Role | Flow / key state |
|---|---|---|
| Sign in / role home | All | Login -> role navigation; invalid credentials clear error; explicit logout |
| Users | Owner | List -> create/edit/reset -> confirmation; no Manager/Cashier access |
| Catalog / checkout search | All lookup; Owner/Manager maintain | Barcode input with scan/Enter, manual/name fallback; product/location or Unassigned; no inventing unknown product |
| Inventory | Owner/Manager | Product detail -> batches/cost/expiry, receive stock, discrepancy compare -> confirm adjustment, audit |
| Locations | Owner/Manager | Create/rename/assign; filter; delete dialog warns products become Unassigned; cancel or confirm and clear filter |
| CSV import | Owner/Manager | Upload -> validation/duplicate groups -> choose retained rows -> existing matches Replace/Skip -> complete preview -> explicit confirmation -> progress/outcome reasons |
| Draft / checkout | All | Add/remove/qty, subtotal/current offer/discount/total -> Save explicitly or Push paid bill after external check; error preserves draft, receipt on success |
| Offers | Owner/Manager | List with scheduled/active/expired/cancelled; type/value/date/time; overlap feedback; edit active or cancel; server effective time |
| Refund request | Cashier | Receipt lookup -> eligible lines/amount -> Pending confirmation; clear cutoff/excess errors |
| Refund decisions / returns | Owner/Manager (Cashier initial inspection) | Review Pending -> approve/reject -> external confirmation; separate disposition pending/resellable/non-resellable; stock only on manager decision |
| Reports / alerts / insights | Owner/Manager | Date filters, actual units/totals, low/out/expiry; missing data shown, explanation and explicit threshold acceptance |
| History / audit | Permitted roles | Receipt lookup, linked refund statuses; audit previous/new values restricted to Owner/Manager |

Core checkout wireflow: [Search] -> [Draft lines | quantity | subtotal] -> [Current offer + total] -> [Save] or [Push after external payment] -> [Receipt or actionable conflict]. CSV wireflow: [File] -> [Rejected rows + duplicate choices] -> [Match decisions] -> [Preview] -> [Confirm] -> [Outcome]. No unnecessary charts/animations in cashier-critical path. Validate actual UI with five participants per NFR-04.
