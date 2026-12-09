import { preloadWorkspaceRoute } from '../../services/routePreload';
import { isInventoryProduct } from '../../services/inventoryPolicy';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Activity, Barcode, Bell, ChartNoAxesCombined, ChevronDown, ChevronRight, CircleHelp, CloudUpload, Command, Eye, FileText, History, LayoutDashboard, Menu, Moon, Package, PanelLeftClose, PanelLeftOpen, Plus, ReceiptText, Search, Settings, Sun, Users, Wallet, X } from 'lucide-react';
import { useDatabase } from '../../store';
import { Button, Empty, IconButton, Logo, Modal, SearchInput, toast } from '../ui';
import ThemePicker from '../ThemePicker';
import BrandWordmark from '../BrandWordmark';



import LoadingSkeleton from '../LoadingSkeleton';
import NavigationDrawer from './NavigationDrawer';
import StatusBar from './StatusBar';
import type { ShopSettings } from '../../types';
import { appearanceThemeForMode, themeModeFor } from '../../data/themes';
import { applyDocumentTheme, setDeviceAppearance, useAppearance } from '../../services/appearance';
import { ownsRoute, routeTitle } from '../../services/navigation';
import { searchWorkspace } from '../../services/search';
import { shortcutTitle } from '../../services/shortcuts';
import ShortcutHelp from '../ShortcutHelp';
import { useWorkspaceKeyboard } from '../../hooks/useWorkspaceKeyboard';
import { useBrowserAutofill } from '../../hooks/useBrowserAutofill';




const navGroups = [
  { label: 'WORKSPACE', items: [['/', 'Overview', LayoutDashboard], ['/quick-billing', 'Billing', ReceiptText], ['/billing', 'Bill history', History], ['/inventory', 'Inventory', Package], ['/customers', 'Customers', Users], ['/prescriptions', 'Eye prescriptions', Eye]] },
  { label: 'BUSINESS', items: [['/expenses', 'Expenses', Wallet], ['/reports', 'Reports', ChartNoAxesCombined], ['/backup', 'Demo & exports', CloudUpload]] },
  { label: 'SYSTEM', items: [['/activity', 'Recent activity', Activity], ['/settings', 'Settings', Settings]] }
] as const;

function GlobalSearch({ close }: { close: () => void }) {
  const db = useDatabase(); const navigate = useNavigate(); const [query, setQuery] = useState('');
  const searchTerm = query.trim();
  const found = useMemo(() => searchTerm ? searchWorkspace(db, searchTerm) : { products: [], invoices: [], customers: [] }, [db, searchTerm]);
  const groups = [
    { name: 'Products', path: '/inventory', rows: found.products.map(p => ({ key: p.id, title: p.name, description: p.sku, path: '/inventory?product=' + p.id, icon: Package })) },
    { name: 'Invoices', path: '/billing', rows: found.invoices.map(i => ({ key: i.id, title: i.number, description: i.customerName, path: i.orderOnly ? '/customers/orders?bill=' + i.id : i.status === 'draft' ? '/billing/new?draft=' + i.id : '/billing/' + i.id, icon: FileText })) },
    { name: 'Customers', path: '/customers', rows: found.customers.map(c => ({ key: c.id, title: c.name, description: c.phone, path: '/customers?customer=' + c.id, icon: Users })) },
  ];
  const hasResults = groups.some(group => group.rows.length);
  return <Modal title="Search workspace" subtitle="Find a customer, product or invoice." onClose={close}><SearchInput autoFocus value={query} onChange={setQuery} placeholder="Search your workspace…" /><div className="search-results">{searchTerm ? hasResults ? groups.map(group => <section key={group.name} aria-label={group.name}><h3>{group.name}</h3>{group.rows.map(r => <button key={r.key} onClick={() => { navigate(r.path); close(); }}><r.icon size={18} /><span><strong>{r.title}</strong><small className={group.name === 'Products' ? 'sku-full' : undefined}>{r.description}</small></span><ChevronRight size={16} /></button>)}<button className="text-link" onClick={() => { navigate(`${group.path}?q=${encodeURIComponent(query)}`); close(); }}>View all {group.name.toLowerCase()}</button></section>) : <Empty title="No matches found" description="Try a name, mobile number, SKU or invoice number." /> : <div className="search-hint"><Command size={24} /><p>Type to search your records.</p></div>}</div><div className="dialog-footnote"><kbd>Esc</kbd> Close · <kbd>Tab</kbd> Move between results</div></Modal>;
}
export default function Shell() {
  useWorkspaceKeyboard();
  useBrowserAutofill();
  const db = useDatabase(); const location = useLocation(); const navigate = useNavigate();
  const device = useAppearance(db.settings);
  const [search, setSearch] = useState(false); const [menu, setMenu] = useState(false); const [alerts, setAlerts] = useState(false);
  const [help, setHelp] = useState(false); const [appearance, setAppearance] = useState(false); const [userMenu, setUserMenu] = useState(false); const [themeError, setThemeError] = useState('');
  const [rail, setRail] = useState(() => { try { return localStorage.getItem('patel-optics-demo:sidebar-rail') === 'true'; } catch { return false; } });
  const handledPanel = useRef('');
  const isCheckout = location.pathname === '/billing/new'; const low = db.products.filter(p => isInventoryProduct(p) && !p.archived && p.stock <= p.minStock);
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [location.pathname]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target;
      if ((target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) || document.querySelector('dialog[open]') || event.repeat || event.defaultPrevented) return;
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && !event.isComposing && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearch(true); }
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, [navigate]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { applyDocumentTheme(device.theme, media.matches); document.documentElement.dataset.compact = String(device.compact); };
    apply(); media.addEventListener('change', apply); return () => media.removeEventListener('change', apply);
  }, [device.theme, device.compact]);
  const setPreference = (change: Partial<Pick<ShopSettings, "theme" | "compact">>) => setThemeError(setDeviceAppearance(change));
  const toggleRail = useCallback(() => { setRail(previous => { const value = !previous; try { localStorage.setItem('patel-optics-demo:sidebar-rail', String(value)); } catch { /* The rail remains usable without persistent preferences. */ } return value; }); }, []);
  useEffect(() => {
    const act = (action: string) => {
      setMenu(false);
      if (action === 'themes') setAppearance(true);
      if (action === 'notifications') setAlerts(true);
      if (action === 'sidebar') toggleRail();
      if (action === 'fullscreen') {
        setRail(true);
        try { localStorage.setItem('patel-optics-demo:sidebar-rail', 'true'); } catch { /* Still collapse this session. */ }
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => toast('Press Esc to leave full screen.'));
        else if (document.documentElement.requestFullscreen) void document.documentElement.requestFullscreen().catch(() => toast('Full screen was blocked by the browser. You can use F11.'));
        else toast('Use your browser full-screen control. The sidebar is collapsed.');
      }
    };
    const handler = (event: Event) => act((event as CustomEvent<string>).detail);
    window.addEventListener('patel:workspace-action', handler);
    const params = new URLSearchParams(location.search), panel = params.get('panel');
    if (panel && ['themes', 'notifications', 'sidebar', 'fullscreen'].includes(panel) && handledPanel.current !== location.key) {
      handledPanel.current = location.key;
      act(panel); params.delete('panel'); navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
    }
    return () => window.removeEventListener('patel:workspace-action', handler);
  }, [location.pathname, location.search, location.key, navigate, toggleRail]);
  const openQuickBilling = () => { if (location.pathname === '/quick-billing') document.querySelector<HTMLInputElement>('[data-quick-name]')?.focus(); else navigate('/quick-billing'); };
  const pageTitle = routeTitle(location.pathname);
  const sidebarContent = <><div className="sidebar-brand-row"><Link to="/" className="brand" title="Patel Optics - Demo" onClick={() => setMenu(false)}><Logo /><BrandWordmark /></Link></div><IconButton label="Close navigation" onClick={() => setMenu(false)}><X size={18} /></IconButton>

    <div className="workspace-line"><span className="workspace-dot" /><span>Portfolio demo</span></div>
    <nav aria-label="Main navigation" onPointerOver={event => { const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href]'); if (link) preloadWorkspaceRoute('/' + link.pathname.slice(import.meta.env.BASE_URL.length).replace(/^\//, '')); }} onFocus={event => { const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href]'); if (link) preloadWorkspaceRoute('/' + link.pathname.slice(import.meta.env.BASE_URL.length).replace(/^\//, '')); }}>{navGroups.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(([path, title, Icon]) => <div key={path}><Link title={shortcutTitle(path) || title} aria-label={title} aria-current={ownsRoute(path, location.pathname) ? "page" : undefined} to={path} className={ownsRoute(path, location.pathname) ? "active" : undefined} onClick={event => { setMenu(false); if (path === '/quick-billing' && location.pathname === '/quick-billing') { event.preventDefault(); openQuickBilling(); } }}><Icon size={18} /><span>{title}</span>{path === '/inventory' && low.length > 0 && <span className="nav-count" aria-label={`${low.length} low stock items`}>{low.length}</span>}</Link>{path === '/inventory' && <NavLink className="nav-subaction" title={shortcutTitle("/barcode-labels")} to="/barcode-labels" onClick={() => setMenu(false)}><Barcode size={15} /><span>Barcode labels</span></NavLink>}{path === '/customers' && <NavLink className="nav-subaction" title={shortcutTitle("/customers/orders")} to="/customers/orders" onClick={() => setMenu(false)}><Package size={15} /><span>Orders</span></NavLink>}</div>)}</div>)}</nav>
    <div className="sidebar-bottom"><button className="help-link" title="Help & shortcuts" onClick={() => { setMenu(false); setHelp(true); }}><CircleHelp size={17} /><span>Help & shortcuts</span></button><button className="profile" title="User menu" onClick={() => { setMenu(false); setUserMenu(true); }}><Logo small /><span><strong>{db.settings.owner}</strong><small>Shop owner</small></span><ChevronDown size={14} /></button><button className="sidebar-collapse" onClick={toggleRail} title={rail ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'}>{rail ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span>Collapse sidebar</span></button></div></>;
  return <div className={`app-shell industrial-shell ${rail ? 'sidebar-rail' : ''} ${isCheckout ? 'checkout-shell' : ''}`}><a href="#main-content" className="skip-link">Skip to content</a><aside className="sidebar desktop-sidebar">{sidebarContent}</aside>{menu && <NavigationDrawer onClose={() => setMenu(false)}>{sidebarContent}</NavigationDrawer>}
    <div className="main-shell"><header className="topbar"><div className="breadcrumb"><IconButton label="Open navigation" onClick={() => setMenu(true)}><Menu size={20} /></IconButton><strong>{pageTitle}</strong></div><div className="topbar-actions"><button aria-label="Search workspace" className="global-search" onClick={() => setSearch(true)}><Search size={17} /><span>Search workspace</span><kbd>Ctrl / ⌘ K</kbd></button><IconButton label="View alerts" onClick={() => setAlerts(true)}><Bell size={18} />{db.settings.notifications && low.length > 0 && <span className="notification-dot" />}</IconButton><Button title="Quick billing (Ctrl+B / F2)" onClick={openQuickBilling}><Plus size={16} /><span>New bill</span><kbd>F2</kbd></Button><IconButton label="Open user menu" onClick={() => setUserMenu(true)}><Logo small /></IconButton></div></header>
    <main id="main-content" tabIndex={-1} className="main-content"><div className="demo-banner" role="note"><div><strong>PORTFOLIO DEMO</strong><span>Fictional shop, customers & transactions. Changes stay in this browser.</span></div><Link to="/backup">Demo details & reset<ChevronRight size={15} /></Link></div><Suspense key={location.pathname} fallback={<LoadingSkeleton />}><Outlet /></Suspense></main><StatusBar owner={db.settings.owner} /></div>
    <nav className="mobile-nav" aria-label="Mobile navigation">{[['/', 'Overview', LayoutDashboard], ['/quick-billing', 'Billing', ReceiptText], ['/billing', 'Bill history', History], ['/inventory', 'Stock', Package], ['/customers', 'Customers', Users]].map(([path, label, Icon]) => { const I = Icon as typeof Menu; return <Link aria-current={ownsRoute(path as string, location.pathname) ? "page" : undefined} className={ownsRoute(path as string, location.pathname) ? "active" : undefined} key={path as string} to={path as string}><I size={20} /><span>{label as string}</span></Link>; })}<button onClick={() => setMenu(true)}><Menu size={20} /><span>More</span></button></nav>
    {userMenu && <Modal title={db.settings.owner} subtitle="Preferences for this device" onClose={() => setUserMenu(false)}>{themeError && <p className="alert alert-red" role="alert">{themeError}</p>}<p className="form-note">Demo Shop Team · No account required</p><p className="form-note">Appearance and density apply only on this device.</p><button className="text-link" onClick={() => setThemeError(setDeviceAppearance({ theme: 'sunlit-cobalt' }))}>Default theme · Sunlit Cobalt</button><div className="preference-section"><h3>Appearance</h3><div className="preference-options" role="group" aria-label="Appearance mode">{([['light', 'Light', Sun], ['dark', 'Dark', Moon]] as const).map(([id, label, Icon]) => <button key={id} aria-pressed={themeModeFor(device.theme) === id} onClick={() => setPreference({ theme: appearanceThemeForMode(device.theme, id) })}><Icon size={17} />{label}</button>)}</div><button className="text-link" onClick={() => { setUserMenu(false); setAppearance(true); }}>More color themes<ChevronRight size={15} /></button></div><div className="preference-section"><h3>Density</h3><div className="preference-options" role="group" aria-label="Interface density"><button aria-pressed={device.compact} onClick={() => setPreference({ compact: true })}>Compact</button><button aria-pressed={!device.compact} onClick={() => setPreference({ compact: false })}>Comfortable</button></div></div><div className="form-actions"><Button variant="secondary" onClick={() => { setUserMenu(false); navigate('/settings'); }}><Settings size={16} />Settings</Button><Button onClick={() => setUserMenu(false)}>Done</Button></div></Modal>}
    {appearance && <Modal title="Color themes" subtitle="Your choice is saved on this device and is saved for this demo." onClose={() => setAppearance(false)}>{themeError && <p className="alert alert-red" role="alert">{themeError}</p>}<ThemePicker value={device.theme} onChange={theme => setPreference({ theme })} /></Modal>}
    {search && <GlobalSearch close={() => setSearch(false)} />}
    {alerts && <Modal title="Stock alerts" subtitle="Products that need attention." onClose={() => setAlerts(false)}>{low.length ? low.map(p => <button className="notification-row" key={p.id} onClick={() => { navigate(`/inventory?restock=${p.id}`); setAlerts(false); }}><Package size={18} /><span><strong>{p.name}</strong><small>{p.stock} units left · minimum {p.minStock}</small></span><ChevronRight size={17} /></button>) : <Empty title="All caught up" description="No products need restocking right now." />}</Modal>}
    {help && <Modal title="Help & shortcuts" subtitle="Keyboard shortcuts at a glance" onClose={() => setHelp(false)} wide><ShortcutHelp /><div className="form-actions"><Button variant="secondary" onClick={() => { navigate('/backup'); setHelp(false); }}><CloudUpload size={17} />Demo & exports</Button><Button onClick={() => setHelp(false)}>Done</Button></div></Modal>}
  </div>;
}
