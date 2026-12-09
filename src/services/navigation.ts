export function ownsRoute(path: string, current: string) {
  if (path === '/') return current === '/' || current === '/overview';
  if (path === '/quick-billing') return current === '/quick-billing' || current === '/billing/new';
  if (path === '/billing') return current === '/billing' || (current.startsWith('/billing/') && current !== '/billing/new');
  if (path === '/inventory' && current === '/barcode-labels') return true;
  return current === path || current.startsWith(`${path}/`);
}
export function routeTitle(path: string) {
  if (path === '/') return 'Overview';
  if (path === '/quick-billing') return 'Billing';
  if (path === '/billing') return 'Bill history';
  if (path === '/billing/new') return 'Billing';
  if (path.startsWith('/billing/')) return 'Bill details';
  if (path === '/customers/orders') return 'Customer orders';
  const names: Record<string, string> = { '/overview': 'Overview', '/barcode-labels': 'Barcode labels', '/inventory': 'Inventory', '/customers': 'Customers', '/prescriptions': 'Eye prescriptions', '/expenses': 'Expenses', '/reports': 'Business reports', '/backup': 'Demo & exports', '/activity': 'Recent activity', '/settings': 'Settings' };
  return names[path] || (path.startsWith('/print/') ? 'Print preview' : 'Page not found');
}
