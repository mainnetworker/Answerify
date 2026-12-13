import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppSettings, TestApiKeyResult, UpdateInfo } from '@shared/types';
import { SUPPORTED_MODELS, PREPARATION_DELAY_PRESETS, DEFAULT_GEMINI_MODEL } from '@shared/constants';
import {
  Key,
  Monitor,
  DownloadSimple,
  Play,
  Eye,
  EyeSlash,
  ArrowSquareOut,
  CheckCircle,
  Warning,
  Check,
} from '@phosphor-icons/react';
import { Bubble, Button, Choices, Group, Kbd, Notice, Row, Switch } from './ui';
import { useI18n } from '../i18n';
import { LANGUAGES, modelDescription, TKey } from '@shared/i18n';

type Section = 'key' | 'screen' | 'updates';
type T = ReturnType<typeof useI18n>['t'];

const NAV: { id: Section; label: TKey; Icon: typeof Key }[] = [
  { id: 'key', label: 'nav_key', Icon: Key },
  { id: 'screen', label: 'nav_screen', Icon: Monitor },
  { id: 'updates', label: 'nav_updates', Icon: DownloadSimple },
];

const formatSeconds = (s: number, t: T) =>
  s < 60
    ? `${s} ${t('unit_s')}`
    : `${Math.floor(s / 60)} ${t('unit_min')}${s % 60 ? ` ${s % 60} ${t('unit_s')}` : ''}`;

const intervalPresets = (t: T) => [3, 10, 30, 60, 300].map((value) => ({ value, label: formatSeconds(value, t) }));

const delayPresets = (t: T) =>
  PREPARATION_DELAY_PRESETS.map((p) => ({
    value: p.seconds as number,
    label: p.seconds === 0 ? t('delay_now') : `${p.seconds} ${t('unit_s')}`,
  }));

const isKnownModel = (id: string) => SUPPORTED_MODELS.some((m) => m.id === id);

export const SettingsView: React.FC = () => {
  const { t, lang, setLang } = useI18n();
  const [section, setSection] = useState<Section>('key');
  const [settings, setSettings] = useState<AppSettings | null>(null);

  // Key
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestApiKeyResult | null>(null);

  // Preferences (saved automatically)
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_GEMINI_MODEL);
  const [customModel, setCustomModel] = useState('');
  const [intervalSec, setIntervalSec] = useState(3);
  const [startDelaySec, setStartDelaySec] = useState(3);
  const [opacity, setOpacity] = useState(0.95);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [autoAnswerEnabled, setAutoAnswerEnabled] = useState(true);
  const [savedFlash, setSavedFlash] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Last values known to be on disk; auto-save only fires when something differs
  const lastSaved = useRef<string | null>(null);

  // Start & updates
  const [isStarting, setIsStarting] = useState(false);
  const [startHint, setStartHint] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  const refreshKeyStatus = useCallback(async () => {
    const s = await window.electronAPI.getSettings();
    setSettings(s);
    return s;
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const s = await refreshKeyStatus();
        if (isKnownModel(s.geminiModel)) {
          setSelectedModel(s.geminiModel);
        } else {
          setSelectedModel('custom');
          setCustomModel(s.geminiModel);
        }
        setIntervalSec(s.captureIntervalSec);
        setStartDelaySec(s.captureStartDelaySec ?? 3);
        setOpacity(s.overlayOpacity);
        setAlwaysOnTop(s.alwaysOnTop);
        setAutoAnswerEnabled(s.autoAnswerEnabled ?? true);
        if (!s.hasStoredApiKey) setSection('key');
        lastSaved.current = JSON.stringify([
          s.geminiModel, s.captureIntervalSec, s.captureStartDelaySec ?? 3, s.overlayOpacity, s.alwaysOnTop, s.autoAnswerEnabled ?? true,
        ]);
      } catch (err) {
        console.error('Failed to load settings:', err);
      }
    })();
    void window.electronAPI.getUpdateStatus().then(setUpdateInfo).catch(() => undefined);
    return window.electronAPI.onUpdateStatusChanged(setUpdateInfo);
  }, [refreshKeyStatus]);

  const activeModel = selectedModel === 'custom' ? customModel.trim() : selectedModel;

  const prefsKey = JSON.stringify([
    activeModel || DEFAULT_GEMINI_MODEL, intervalSec, startDelaySec, opacity, alwaysOnTop, autoAnswerEnabled,
  ]);

  const savePreferences = useCallback(async () => {
    await window.electronAPI.updateSettings({
      geminiModel: activeModel || DEFAULT_GEMINI_MODEL,
      captureIntervalSec: intervalSec,
      captureStartDelaySec: startDelaySec,
      overlayOpacity: opacity,
      alwaysOnTop,
      autoAnswerEnabled,
    });
    await window.electronAPI.setAlwaysOnTop(alwaysOnTop);
    lastSaved.current = prefsKey;
  }, [prefsKey, activeModel, intervalSec, startDelaySec, opacity, alwaysOnTop, autoAnswerEnabled]);

  // Every change is saved shortly after it is made; there is no Save button to forget
  useEffect(() => {
    if (lastSaved.current === null || lastSaved.current === prefsKey) return;
    if (selectedModel === 'custom' && !customModel.trim()) return;
    const timer = setTimeout(() => {
      savePreferences()
        .then(() => {
          setSaveError(null);
          setSavedFlash(true);
          setTimeout(() => setSavedFlash(false), 1600);
        })
        .catch((err) => setSaveError(err instanceof Error ? err.message : String(err)));
    }, 450);
    return () => clearTimeout(timer);
  }, [savePreferences, prefsKey, selectedModel, customModel]);

  const handleTest = async (keyOverride?: string) => {
    setIsTesting(true);
    setTestResult(null);
    try {
      setTestResult(await window.electronAPI.testApiKey(keyOverride, activeModel || DEFAULT_GEMINI_MODEL));
    } catch (err) {
      setTestResult({ valid: false, error: err instanceof Error ? err.message : String(err) });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveKey = async () => {
    const key = apiKeyInput.trim();
    if (!key) return;
    setIsSavingKey(true);
    try {
      await window.electronAPI.saveApiKey(key);
      setApiKeyInput('');
      setShowKey(false);
      setStartHint(false);
      await refreshKeyStatus();
      await handleTest();
    } catch (err) {
      setTestResult({ valid: false, error: err instanceof Error ? err.message : String(err) });
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleClearKey = async () => {
    if (!window.confirm(t('key_clear_confirm'))) return;
    await window.electronAPI.clearApiKey();
    setTestResult(null);
    await refreshKeyStatus();
  };

  const hasKey = Boolean(settings?.hasStoredApiKey);

  const handleStart = async () => {
    if (!hasKey && !apiKeyInput.trim()) {
      setSection('key');
      setStartHint(true);
      setTimeout(() => document.getElementById('api-key')?.focus(), 0);
      return;
    }
    setIsStarting(true);
    try {
      if (apiKeyInput.trim()) {
        await window.electronAPI.saveApiKey(apiKeyInput.trim());
        setApiKeyInput('');
      }
      await savePreferences();
      await window.electronAPI.startAssistant();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsStarting(false);
    }
  };

  const modelName =
    SUPPORTED_MODELS.find((m) => m.id === activeModel)?.name ?? (activeModel || DEFAULT_GEMINI_MODEL);
  const title = t(NAV.find((n) => n.id === section)!.label);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-paper text-text">
      {/* Navigation */}
      <nav aria-label={t('nav_sections')} className="flex w-[216px] flex-shrink-0 flex-col px-3 pb-4 pt-5">
        <div className="mb-6 flex items-center gap-2.5 px-2.5">
          <img src="icon.png" alt="" className="h-7 w-7" draggable={false} />
          <span className="font-display text-[16px] font-semibold tracking-[-0.01em]">Answerify</span>
        </div>
        <ul className="space-y-0.5">
          {NAV.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setSection(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex h-10 w-full items-center gap-3 rounded-md px-3 text-[13.5px] transition-colors ${
                    active ? 'bg-panel font-medium text-text shadow-[0_1px_2px_rgb(0_0_0/0.06)]' : 'text-muted hover:bg-panel/60 hover:text-text'
                  }`}
                >
                  {active && <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-ink" />}
                  <Icon size={18} weight={active ? 'fill' : 'regular'} className={active ? 'text-ink' : ''} />
                  {t(label)}
                  {id === 'updates' && updateInfo?.status === 'AVAILABLE' && (
                    <span className="ml-auto rounded-full bg-ink px-1.5 text-[11px] font-semibold text-on-ink">{t('badge_new')}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto px-1">
          <div role="radiogroup" aria-label={t('language')} className="flex rounded-full bg-sunken p-0.5">
            {LANGUAGES.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={lang === l.id}
                title={l.name}
                lang={l.id}
                onClick={() => setLang(l.id)}
                className={`h-7 flex-1 rounded-full text-[12.5px] font-medium transition-colors ${
                  lang === l.id ? 'bg-panel text-text shadow-[0_1px_2px_rgb(0_0_0/0.12)]' : 'text-muted hover:text-text'
                }`}
              >
                {l.short}
              </button>
            ))}
          </div>
          <p className="tabular mt-3 px-2 text-[12px] text-faint">{t('version', { v: updateInfo?.currentVersion ?? '—' })}</p>
        </div>
      </nav>

      {/* Page */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[620px] px-8 pb-10 pt-6">
            <h1 className="mb-6 font-display text-[24px] font-semibold tracking-[-0.015em]">{title}</h1>

            {section === 'key' && (
              <div className="space-y-7">
                <Group
                  title={t('key_title')}
                  description={t('key_desc')}
                >
                  {hasKey && (
                    <Row
                      label={t('key_saved')}
                      description={<span className="tabular font-mono text-[12.5px]">{settings?.maskedApiKey}</span>}
                      control={
                        <>
                          <Button size="sm" onClick={() => void handleTest()} busy={isTesting}>
                            {t('btn_test')}
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => void handleClearKey()}>
                            {t('btn_delete')}
                          </Button>
                        </>
                      }
                    />
                  )}
                  <Row label={t(hasKey ? 'key_replace' : 'key_enter')} htmlFor="api-key">
                    <form
                      className="flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveKey();
                      }}
                    >
                      <div className="relative flex-1">
                        <input
                          id="api-key"
                          type={showKey ? 'text' : 'password'}
                          autoComplete="off"
                          spellCheck={false}
                          placeholder={t('key_placeholder')}
                          value={apiKeyInput}
                          onChange={(e) => {
                            setApiKeyInput(e.target.value);
                            setStartHint(false);
                          }}
                          className={`h-9 w-full rounded-md border bg-sunken pl-3 pr-10 font-mono text-[13px] text-text placeholder:font-sans placeholder:text-faint focus:border-ink focus:outline-none ${
                            startHint ? 'border-warn' : 'border-line'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey(!showKey)}
                          aria-label={t(showKey ? 'key_hide' : 'key_show')}
                          className="absolute right-1 top-1/2 flex h-7 w-8 -translate-y-1/2 items-center justify-center rounded text-faint hover:text-text"
                        >
                          {showKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      <Button type="submit" variant="primary" disabled={!apiKeyInput.trim()} busy={isSavingKey}>
                        {t('btn_save')}
                      </Button>
                    </form>
                    {startHint && (
                      <p className="mt-2 text-[12.5px] text-warn">{t('key_start_hint')}</p>
                    )}
                    <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
                      {t('key_get')}
                      <LinkButton url="https://aistudio.google.com/apikey">Google AI Studio</LinkButton>
                      <LinkButton url="https://console.cloud.google.com/vertex-ai/studio/settings/api-keys">
                        Vertex AI (Google Cloud)
                      </LinkButton>
                    </p>
                  </Row>
                </Group>

                {isTesting && <Notice tone="busy" title={t('key_testing')} />}
                {!isTesting && testResult?.valid && (
                  <Notice tone="ok" title={t('key_ok')}>
                    {t('key_ok_body', { model: testResult.model ?? '', ms: testResult.latencyMs ?? 0 })}
                  </Notice>
                )}
                {!isTesting && testResult && !testResult.valid && (
                  <Notice tone="err" title={t('key_fail')}>
                    {testResult.error}
                  </Notice>
                )}

                <Group title={t('model_title')} description={t('model_desc')}>
                  <div role="radiogroup" aria-label={t('model_title')} className="divide-y divide-line">
                    {SUPPORTED_MODELS.map((m) => (
                      <ModelOption
                        key={m.id}
                        selected={selectedModel === m.id}
                        onSelect={() => setSelectedModel(m.id)}
                        name={m.name}
                        description={modelDescription(lang, m.id, m.description)}
                        recommended={m.id === DEFAULT_GEMINI_MODEL}
                        recommendedLabel={t('model_recommended')}
                      />
                    ))}
                    <ModelOption
                      selected={selectedModel === 'custom'}
                      onSelect={() => setSelectedModel('custom')}
                      name={t('model_custom')}
                      description={t('model_custom_desc')}
                    >
                      {selectedModel === 'custom' && (
                        <input
                          autoFocus
                          spellCheck={false}
                          placeholder={t('model_custom_ph')}
                          value={customModel}
                          onChange={(e) => setCustomModel(e.target.value)}
                          className="mt-2.5 h-9 w-full rounded-md border border-line bg-sunken px-3 font-mono text-[13px] placeholder:text-faint focus:border-ink focus:outline-none"
                        />
                      )}
                    </ModelOption>
                  </div>
                </Group>
              </div>
            )}

            {section === 'screen' && (
              <div className="space-y-7">
                <Group title={t('watch_title')} description={t('watch_desc')}>
                  <Row
                    label={t('auto_answer')}
                    description={t('auto_answer_desc')}
                    control={<Switch checked={autoAnswerEnabled} onChange={setAutoAnswerEnabled} label={t('auto_answer')} />}
                  />
                  <Row
                    label={t('interval')}
                    description={t('interval_desc')}
                    control={<Value>{formatSeconds(intervalSec, t)}</Value>}
                  >
                    <input
                      type="range"
                      min={2}
                      max={600}
                      step={1}
                      value={intervalSec}
                      aria-label={t('interval')}
                      onChange={(e) => setIntervalSec(Number(e.target.value))}
                      className="mb-3 w-full"
                    />
                    <Choices label={t('interval')} options={intervalPresets(t)} value={intervalSec} onChange={setIntervalSec} />
                  </Row>
                  <Row
                    label={t('delay')}
                    description={t('delay_desc')}
                    control={<Value>{startDelaySec === 0 ? t('delay_now') : `${startDelaySec} ${t('unit_s')}`}</Value>}
                  >
                    <Choices label={t('delay')} options={delayPresets(t)} value={startDelaySec} onChange={setStartDelaySec} />
                  </Row>
                </Group>

                <Group title={t('window_title')} description={t('window_desc')}>
                  <Row label={t('opacity')} control={<Value>{Math.round(opacity * 100)}%</Value>}>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={opacity}
                      aria-label={t('opacity')}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setOpacity(v);
                        void window.electronAPI.setOverlayOpacity(v);
                      }}
                      className="w-full"
                    />
                  </Row>
                  <Row
                    label={t('on_top')}
                    description={t('on_top_desc')}
                    control={<Switch checked={alwaysOnTop} onChange={setAlwaysOnTop} label={t('on_top')} />}
                  />
                  <Row
                    label={t('shortcut')}
                    description={t('shortcut_desc')}
                    control={
                      <span className="flex items-center gap-1">
                        <Kbd>Ctrl</Kbd>
                        <Kbd>Shift</Kbd>
                        <Kbd>Space</Kbd>
                      </span>
                    }
                  />
                </Group>
              </div>
            )}

            {section === 'updates' && <UpdatesPanel info={updateInfo} onInfo={setUpdateInfo} />}
          </div>
        </main>

        {/* Start bar: always visible, says whether the app is ready */}
        <footer className="flex h-[68px] flex-shrink-0 items-center gap-4 border-t border-line bg-paper px-8">
          <div className="min-w-0 flex-1 text-[13px]">
            {saveError ? (
              <span className="flex items-center gap-2 text-err">
                <Warning size={17} weight="fill" /> {t('save_failed', { e: saveError })}
              </span>
            ) : hasKey ? (
              <span className="flex items-center gap-2 text-muted">
                <CheckCircle size={17} weight="fill" className="text-ok" />
                <span className="truncate">
                  {t('ready_model')} <span className="text-text">{modelName}</span>
                </span>
              </span>
            ) : (
              <span className="flex items-center gap-2 text-muted">
                <Warning size={17} weight="fill" className="text-warn" />
                {t('need_key')}
              </span>
            )}
          </div>
          <span
            aria-live="polite"
            className={`flex items-center gap-1 text-[12.5px] text-muted transition-opacity ${savedFlash ? 'opacity-100' : 'opacity-0'}`}
          >
            <Check size={14} weight="bold" /> {t('saved')}
          </span>
          <Button variant="primary" size="lg" onClick={() => void handleStart()} busy={isStarting}>
            {!isStarting && <Play size={16} weight="fill" />}
            {t('btn_start')}
          </Button>
        </footer>
      </div>
    </div>
  );
};

const Value: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="tabular min-w-[56px] text-right text-[13px] font-medium text-text">{children}</span>
);

const LinkButton: React.FC<{ url: string; children: React.ReactNode }> = ({ url, children }) => (
  <button
    type="button"
    onClick={() => void window.electronAPI.openExternal(url)}
    className="inline-flex items-center gap-1 font-medium text-ink hover:underline"
  >
    {children}
    <ArrowSquareOut size={13} />
  </button>
);

const ModelOption: React.FC<{
  selected: boolean;
  onSelect: () => void;
  name: string;
  description: string;
  recommended?: boolean;
  recommendedLabel?: string;
  children?: React.ReactNode;
}> = ({ selected, onSelect, name, description, recommended, recommendedLabel, children }) => (
  <div className={`px-4 py-3 transition-colors ${selected ? 'bg-ink/[0.05]' : 'hover:bg-sunken/60'}`}>
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="flex w-full items-center gap-3.5 text-left">
      <Bubble filled={selected} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[13.5px] font-medium text-text">
          {name}
          {recommended && <span className="rounded-full bg-ok/10 px-2 text-[11.5px] font-medium text-ok">{recommendedLabel}</span>}
        </span>
        <span className="block text-[12.5px] text-muted">{description}</span>
      </span>
    </button>
    {children && <div className="pl-[32px]">{children}</div>}
  </div>
);

const UpdatesPanel: React.FC<{ info: UpdateInfo | null; onInfo: (i: UpdateInfo) => void }> = ({ info, onInfo }) => {
  const { t } = useI18n();
  const [checking, setChecking] = useState(false);
  const status = info?.status ?? 'IDLE';

  const check = async () => {
    setChecking(true);
    try {
      onInfo(await window.electronAPI.checkForUpdates());
    } catch (err) {
      console.error('Update check failed:', err);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-5">
      <Group>
        <Row
          label={`Answerify ${info?.currentVersion ?? ''}`.trim()}
          description={
            status === 'AVAILABLE'
              ? t('upd_available', { v: info?.latestVersion ?? '' })
              : status === 'NOT_AVAILABLE'
                ? t('upd_latest')
                : status === 'DOWNLOADING'
                  ? t('upd_downloading', { p: Math.round(info?.progressPercent ?? 0) })
                  : status === 'DOWNLOADED'
                    ? t('upd_downloaded')
                    : t('upd_idle')
          }
          control={
            status === 'AVAILABLE' ? (
              <Button variant="primary" size="sm" onClick={() => void window.electronAPI.downloadUpdate()}>
                {t('btn_download')}
              </Button>
            ) : status === 'DOWNLOADED' ? (
              <Button variant="primary" size="sm" onClick={() => void window.electronAPI.installUpdate()}>
                {t('btn_install')}
              </Button>
            ) : (
              <Button size="sm" onClick={() => void check()} busy={checking || status === 'CHECKING'} disabled={status === 'DOWNLOADING'}>
                {t('btn_test')}
              </Button>
            )
          }
        >
          {status === 'DOWNLOADING' && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sunken">
              <div
                className="h-full rounded-full bg-ink transition-[width]"
                style={{ width: `${Math.min(100, Math.max(4, info?.progressPercent ?? 0))}%` }}
              />
            </div>
          )}
        </Row>
      </Group>
      {status === 'ERROR' && (
        <Notice tone="err" title={t('upd_error')}>
          {info?.errorMessage ?? t('upd_error_body')}
        </Notice>
      )}
    </div>
  );
};
