import React, { useEffect, useState } from 'react';
import { FloatingOverlay } from './components/FloatingOverlay';
import { SettingsView } from './components/SettingsView';
import { I18nProvider } from './i18n';

const viewFromHash = () => (window.location.hash === '#settings' ? 'settings' : 'overlay');

export const App: React.FC = () => {
  const [view, setView] = useState<'overlay' | 'settings'>(viewFromHash);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return <I18nProvider>{view === 'settings' ? <SettingsView /> : <FloatingOverlay />}</I18nProvider>;
};
