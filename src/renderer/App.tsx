import React, { useEffect, useState } from 'react';
import { FloatingOverlay } from './components/FloatingOverlay';
import { SettingsView } from './components/SettingsView';
import { OnboardingView } from './components/OnboardingView';

export const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<'overlay' | 'settings' | 'onboarding'>('overlay');

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash === 'settings') {
        setCurrentView('settings');
      } else if (hash === 'onboarding') {
        setCurrentView('onboarding');
      } else {
        setCurrentView('overlay');
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  switch (currentView) {
    case 'settings':
      return <SettingsView />;
    case 'onboarding':
      // OnboardingView closes its own window and brings up the overlay when finished
      return <OnboardingView />;
    case 'overlay':
    default:
      return <FloatingOverlay />;
  }
};
