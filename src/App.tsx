import { lazy, Suspense } from 'react';
import { createBrowserRouter, createRoutesFromElements, Link, Outlet, Route, RouterProvider, useLocation } from 'react-router-dom';
import { UnsavedWorkProvider } from './components/UnsavedWork';
import Shell from './components/layout/Shell';
import KeyboardShortcuts from './components/KeyboardShortcuts';
import RouteOrientation from './components/RouteOrientation';
import { Toaster } from './components/ui';
import LoadingSkeleton from './components/LoadingSkeleton';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const QuickBilling = lazy(() => import('./pages/QuickBilling'));
const BarcodeLabels = lazy(() => import('./pages/BarcodeLabels'));
const LabelPrint = lazy(() => import('./pages/LabelPrint'));
const Billing = lazy(() => import('./pages/Billing'));
const BillEditor = lazy(() => import('./pages/BillEditor'));
const BillDetails = lazy(() => import('./pages/BillDetails'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Customers = lazy(() => import('./pages/Customers'));
const Orders = lazy(() => import('./pages/Orders'));
const Prescriptions = lazy(() => import('./pages/Prescriptions'));
const Expenses = lazy(() => import('./pages/Expenses'));
const Reports = lazy(() => import('./pages/Reports'));
const BackupStorage = lazy(() => import('./pages/BackupStorage'));
const AuditLog = lazy(() => import('./pages/AuditLog'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const PrintPage = lazy(() => import('./pages/PrintPage'));

function BillEditorRoute() { const location = useLocation(); return <BillEditor key={location.key} />; }
const router = createBrowserRouter(createRoutesFromElements(<Route element={<UnsavedWorkProvider><KeyboardShortcuts /><RouteOrientation /><Suspense fallback={<LoadingSkeleton />}><Outlet /></Suspense><Toaster /></UnsavedWorkProvider>}><Route path="/print/labels/:id" element={<LabelPrint />} /><Route path="/print/:kind/:id" element={<PrintPage />} /><Route element={<Shell />}><Route index element={<Dashboard />} /><Route path="quick-billing" element={<QuickBilling />} /><Route path="overview" element={<Dashboard />} /><Route path="barcode-labels" element={<BarcodeLabels />} /><Route path="billing" element={<Billing />} /><Route path="billing/new" element={<BillEditorRoute />} /><Route path="billing/:id" element={<BillDetails />} /><Route path="inventory" element={<Inventory />} /><Route path="customers" element={<Customers />} /><Route path="customers/orders" element={<Orders />} /><Route path="prescriptions" element={<Prescriptions />} /><Route path="expenses" element={<Expenses />} /><Route path="reports" element={<Reports />} /><Route path="backup" element={<BackupStorage />} /><Route path="activity" element={<AuditLog />} /><Route path="settings" element={<SettingsPage />} /><Route path="*" element={<div className="empty-state"><h1>This page isn’t here</h1><p>Return to your workspace to continue.</p><Link className="btn btn-primary" to="/">Go to overview</Link></div>} /></Route></Route>), { basename: import.meta.env.BASE_URL });
export default function App() { return <RouterProvider router={router} />; }
