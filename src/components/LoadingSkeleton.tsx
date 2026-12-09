import { LoadingIndicator } from './LoadingIndicator';
export default function LoadingSkeleton() {
  return <div className="workspace-skeleton workspace-route-loading" data-route-loading aria-busy="true"><div className="route-loading-content"><LoadingIndicator variant="page" label="Loading your page…" /><p>Your workspace will be ready in a moment.</p><div className="route-skeleton-cards" aria-hidden="true">{[0, 1, 2].map(i => <div key={i}><i /><span /><span /></div>)}</div></div></div>;
}
