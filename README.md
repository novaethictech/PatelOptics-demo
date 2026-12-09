# PatelOptics-Demo

Standalone portfolio demo based on local main commit `169a1b08a2054adf7d3bfcc32ad4269b3573766d`. Original project files are unchanged. A remote refresh was unavailable: GitHub returned "Repository not found".

The shop is **Patel Optics - Demo**. All sample people, contacts, brands, staff, suppliers, addresses, prescriptions and transactions are fictional. Phone placeholders are deliberately invalid and emails use example.com.

## Run

Requires Node.js 22+ and npm. Run `npm ci`, then `npm run dev`. Open http://127.0.0.1:5175. On Windows, double-click `Start-Demo.cmd`.

## Sample records

- 128 customers and 60 products in five categories.
- 160 completed invoices totaling exactly **₹8,00,000** over 112 days.
- Matching paid, partial and unpaid payment records and reconciled inventory.
- 96 prescriptions, 30 expenses, 8 unbilled supplier orders.
- Pending, processing, arrived and delivered lens orders.

The history ends on the day samples are generated. **Demo & exports → Reset demo data** refreshes all dates and restores the original samples. Reloading preserves local edits.

## Storage and privacy

No Firebase SDK, backend database, authentication, Google Drive or production deployment configuration. Isolated browser localStorage keys begin with `patel-optics-demo:`. If storage is unavailable, session mode displays a notice. Bill numbers and SKUs are assigned locally.

Message tools preview fictional text; messaging is disabled. Printed invoices carry a demo notice. The application does not register a service worker. Host on its own origin.

## Build and deploy

Run `npm run build`. Upload `dist/` to a static host. `npm run preview` serves the build at http://127.0.0.1:4175.

Netlify SPA redirects are included in dist; vercel.json provides Vercel routing. Other hosts should serve index.html for application routes. Use the site root; subdirectory hosting requires configuring both Vite base and router basename.

### Firebase Hosting

`npm run build:firebase` creates a build for `/PatelOptics-demo/` under `.firebase-hosting/`. The included `firebase.json` targets the `novaethic-tech` Hosting site and handles deep links. Deploy with `firebase deploy --only hosting --project novaethic-tech --account novaethic.tech@gmail.com` after building.

Firebase Hosting releases replace the site's entire deployed file set and configuration. This configuration was created for a site with no existing live release; if other projects are added to the same site, incorporate their files and routing rules before the next deploy.

## Validation

Run `npm run typecheck`, `npm run lint`, and `npm test`. Business tests cover bills, payments, stock, orders, exports and samples. The pure helpers in src/test-support are used only by inherited tests and contain no network or persistence connections.
