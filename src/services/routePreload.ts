/** Load only the tab a person points at or focuses. Imports reuse the router cache. */
const routes: Record<string, () => Promise<unknown>> = {
  '/': () => import('../pages/Dashboard'),
  '/quick-billing': () => import('../pages/QuickBilling'),
  '/billing': () => import('../pages/Billing'),
  '/overview': () => import('../pages/Dashboard'),
  '/inventory': () => import('../pages/Inventory'),
  '/barcode-labels': () => import('../pages/BarcodeLabels'),
  '/customers': () => import('../pages/Customers'),
  '/customers/orders': () => import('../pages/Orders'),
  '/prescriptions': () => import('../pages/Prescriptions'),
  '/expenses': () => import('../pages/Expenses'),
  '/reports': () => import('../pages/Reports'),
  '/backup': () => import('../pages/BackupStorage'),
  '/activity': () => import('../pages/AuditLog'),
  '/settings': () => import('../pages/Settings'),
};
const requested = new Set<string>();
export function preloadWorkspaceRoute(path: string) {
  if (!routes[path] || requested.has(path)) return;
  requested.add(path);
  void routes[path]().catch(() => { requested.delete(path); });
}
