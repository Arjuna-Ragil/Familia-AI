import { useState, useEffect } from 'react';
import VrmViewer from './components/VrmViewer';
import SettingsPage from './pages/SettingsPage';
import HistoryPage from './pages/HistoryPage';
import './style.css';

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

  if (route === 'settings') return <SettingsPage />;
  if (route === 'history') return <HistoryPage />;
  return <VrmViewer />;
}

export default App;
