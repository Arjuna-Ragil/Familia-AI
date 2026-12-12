import { useState, useEffect, lazy, Suspense } from 'react';
import './style.css';

const VrmViewer = lazy(() => import('./components/VrmViewer'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));

function resolveRoute(hash) {
  const clean = (hash || '').toLowerCase();
  if (clean.startsWith('#/settings')) return 'settings';
  if (clean.startsWith('#/history')) return 'history';
  return 'main';
}

function App() {
  const [route, setRoute] = useState(() => resolveRoute(window.location.hash));

  useEffect(() => {
    const onHashChange = () => setRoute(resolveRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <Suspense fallback={null}>
      {route === 'settings' ? <SettingsPage /> : route === 'history' ? <HistoryPage /> : <VrmViewer />}
    </Suspense>
  );
}

export default App;
