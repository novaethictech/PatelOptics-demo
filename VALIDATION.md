# Demo validation

- Source: local main commit 169a1b08a2054adf7d3bfcc32ad4269b3573766d.
- TypeScript typecheck: passed.
- ESLint: passed.
- Production build: passed. Optional Excel export remains a separately loaded large chunk.
- Automated tests: 282 passed, 0 failed across 39 test files.
- Standalone store tests cover local bill creation, permanent numbering, payment persistence, stock changes, reload, reset and isolated storage.
- Seed checks cover exact INR 800,000 sales, 112-day history, 128 customers, 60 products, contacts, links, invoice calculations and stock-ledger reconciliation.
- Real browser checks: populated overview, inventory, customers, orders, prescriptions, reports, settings, recent activity and demo information.
- The All time report shows INR 800,000 billed, INR 675,000 received and INR 125,000 remaining.
- Message preview checked: fictional contact, sample address and messaging disabled.
- Mobile view checked at 390 × 844 with no horizontal page overflow.
- Browser console: no captured errors.
- Production Firebase config, authentication, database adapters, Google Drive integrations, Android production host references, CI deployment workflow and historical screenshot/docs removed from this copy.
- Firebase package: absent. Source and build scan found no production project domains, shop contacts, Google APIs or WhatsApp URLs.
- Original project's tracked files remain unchanged.
