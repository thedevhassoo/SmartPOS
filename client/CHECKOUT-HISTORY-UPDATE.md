# Checkout and history maintenance update

Based on the client from SmartPOS_Final_Complete.zip. Includes the Push warning fix and preserves prior receipt, payment persistence, navigation and styling work.

- The uncertain-payment warning is hidden while Push is in progress. On uncertain failure it remains visible, preserving the original draft key and payment payload for retry. Known payment or stock validation failures are not labeled uncertain.
- Quantity buttons retain stable DOM identity and dimensions. Quantity and line subtotal update immediately; the row no longer animates its layout or remounts the quantity value for every edit. Last known item metadata remains visible while requesting a new authoritative quote. Save and payment confirmation are blocked until the quote matches the current cart. Outdated quote responses are ignored.
- Sales history and audit trail load automatically when an Owner or Manager opens Receipts & history. Refresh buttons are optional. Cashiers retain receipt-ID lookup; restricted management history is not requested for cashiers.
- Sales and audit records sort by event timestamp descending. Refund history sorts by requested timestamp, saved drafts by saved timestamp, CSV jobs by created timestamp, and stock batches by received timestamp. No data is modified by sorting.
- Added date ordering unit tests and mocked-browser regression tests for checkout and history. Existing server and database are unchanged.

## Apply

Replace the client folder with this client directory, preserving any local custom configuration you need. Run npm install if dependencies are missing. Run npm run dev or npm run build for Express-served LAN deployment. No migration is required.

## Verification

31 server domain tests passed against the original consolidated server. Client TypeScript/TSX syntax, relative imports and CSS parsing passed. Date-ordering and payment assertions passed directly under Node; strict TypeScript checking passed for the standalone ordering and payment helpers. Full React build, Vitest and Playwright browser execution could not be run because project npm dependencies are not installed in this environment.

Run npm run test:unit and npm run build locally. With the application running, run npm run test:e2e -- checkout-ui-regression.spec.ts (set E2E_URL to the running application URL, e.g. http://127.0.0.1:5173 for Vite). The new browser tests mock API responses and do not mutate a database.
