import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './services/installation';
import { paletteCss } from './data/themes';
import BrandWordmark from './components/BrandWordmark';

import App from './App';
import { applyStartupAppearance } from './services/appearance';
import './styles/index.css';
import './styles/workspace.css';
import './styles/appearance.css';
import './styles/quick-billing.css';
import './styles/industrial.css';
import './styles/aesthetic-themes.css';
import './styles/billing.css';
import './styles/orders.css';
import './styles/customer-accounts.css';
import './styles/brand.css';
import './styles/offline.css';
import './styles/audit.css';

import './styles/loading.css';
import './styles/redesign.css';
import './styles/motion.css';
import './styles/table-surfaces.css';
import './styles/demo.css';

const palettes = document.createElement('style');
palettes.dataset.patelPalettes = 'true'; palettes.textContent = paletteCss(); document.head.append(palettes);
applyStartupAppearance();

function WorkspaceScreen({ title, children, loading = false }: { title: string; children: ReactNode; loading?: boolean }) {
  return <main className="workspace-boot" aria-busy={loading}><BrandWordmark /><div className="workspace-boot-copy"><span className="eyebrow">BUSINESS MANAGER</span><h1>{title}</h1>{children}{loading && <div className="workspace-boot-progress" aria-hidden="true"><span /></div>}</div></main>;
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <WorkspaceScreen title="Let’s get you back to your workspace."><p>The page couldn’t load. Your saved records have not been deleted.</p><button className="btn btn-primary" onClick={() => window.location.reload()}>Reload application</button></WorkspaceScreen>;
    return this.props.children;
  }
}
const root = createRoot(document.getElementById('root')!);
root.render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>);
