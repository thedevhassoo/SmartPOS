# Unified refunds and returns workspace

- Replaced Refund requests, Refund management and Returns & inspection navigation with one Refunds & returns page.
- The page uses one shared refund list, refreshed after each successful operation.
- Receipt verification and partial/full refund requests, approval/rejection, external refund outcome, physical inspection and stock disposition are grouped in one workflow.
- Cashier access remains limited to refund requests, inspection and permitted history. Approval, external outcome and stock disposition are restricted to Owner and Manager. Existing server enforcement is unchanged.
- Combined history includes status filtering, refresh and selectable record details; empty action states explain why an operation is unavailable.
- Previous page URLs redirect to the unified route. Existing animation, design, printing and payment features are retained.

## Apply

Replace the existing client directory with this complete client, preserving any local environment configuration or unrelated customizations. Retain the server and database migration from the receipt/payment persistence update. No new server or database change is required for this UI consolidation.

## Verification

TypeScript syntax, relative imports, CSS parsing, navigation, role guards, redirects and API endpoint preservation were checked. Added browser tests for all three roles. Full browser tests and dependency-based compilation have not been run in this environment.
