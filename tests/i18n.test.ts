import { describe, it, expect } from 'vitest';
import { langFromLocale, translate } from '../src/shared/i18n';

describe('i18n', () => {
  it('fills placeholders in each language', () => {
    expect(translate('uz', 'version', { v: '1.3.0' })).toBe('Versiya 1.3.0');
    expect(translate('ru', 'version', { v: '1.3.0' })).toBe('Версия 1.3.0');
    expect(translate('en', 'key_ok_body', { model: 'm', ms: 12 })).toBe('m answered in 12 ms.');
  });

  it('picks the first-run language from the Windows locale', () => {
    expect(langFromLocale('ru-RU')).toBe('ru');
    expect(langFromLocale('en-US')).toBe('en');
    expect(langFromLocale('uz-Latn-UZ')).toBe('uz');
    expect(langFromLocale('de-DE')).toBe('uz');
    expect(langFromLocale(undefined)).toBe('uz');
  });
});
