# SmartPOS client animation update

This client extends the payment-change version. No API or database changes.
Framer Motion is already included in package.json. Run npm install if needed,
then npm run dev inside client.

## Changes

- Navigation: 340 ms page entry, animated active indicator, hover/tap icon motion,
  rotating sidebar toggle.
- Login: sliding intro and form entrance, staggered feature items. White surfaces retained.
- Shared interface: panel, alert, empty state and initial table row entrances; button press feedback.
- Dashboard: staggered KPI cards, hover lift, animated exact value changes, 650 ms bar-chart rendering.
- POS: product search entrances, cart row entrance and position movement, quantity and total updates,
  live change/shortfall updates, scan feedback while scans are in progress, receipt success icon,
  and notification entrance/exit.
- CSV: step marker spring and progress bar tied to real processed row counts.
- AI insights: staggered card entrances and grow transition for the threshold confirmation dialog.
- Accessibility: respects OS reduced-motion preferences in Framer Motion, CSS and chart rendering.
  CSS motion is disabled during printing. Printed receipt remains a separate document.

Animations do not change transaction data, amounts, or server operations. Monetary values display
immediately without interpolating numbers.

## Verification

- TypeScript/TSX syntax and relative imports: 28 files checked, no errors.
- CSS parsing passed.
- Isolated Chromium CSS checks passed for panels, table rows, sidebar indicators,
  collapsed icons, scan feedback, reduced motion and print.
- Full React/Framer Motion runtime, dependency-aware TypeScript checking and end-to-end
  browser tests were not executed in this environment. Run npm install and npm run build locally.
