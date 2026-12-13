import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Lang, TKey, translate } from '@shared/i18n';

interface I18n {
  lang: Lang;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  /** Saves the language; every open window switches through the settings-changed event. */
  setLang: (lang: Lang) => void;
}

const I18nContext = createContext<I18n>({
  lang: 'uz',
  t: (key, vars) => translate('uz', key, vars),
  setLang: () => undefined,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>('uz');

  useEffect(() => {
    void window.electronAPI.getSettings().then((s) => setLangState(s.language));
    return window.electronAPI.onSettingsChanged((s) => setLangState(s.language));
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    void window.electronAPI.updateSettings({ language: next });
  }, []);

  const value = useMemo<I18n>(
    () => ({ lang, t: (key, vars) => translate(lang, key, vars), setLang }),
    [lang, setLang]
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => useContext(I18nContext);
