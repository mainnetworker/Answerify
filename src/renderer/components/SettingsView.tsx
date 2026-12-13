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

type Section = 'key' | 'screen' | 'updates';

const NAV: { id: Section; label: string; Icon: typeof Key }[] = [
  { id: 'key', label: 'Kalit va model', Icon: Key },
  { id: 'screen', label: 'Ekran va oyna', Icon: Monitor },
  { id: 'updates', label: 'Yangilanish', Icon: DownloadSimple },
];

const INTERVAL_PRESETS = [
  { value: 3, label: '3 s' },
  { value: 10, label: '10 s' },
  { value: 30, label: '30 s' },
  { value: 60, label: '1 daq' },
  { value: 300, label: '5 daq' },
];

const DELAY_PRESETS = PREPARATION_DELAY_PRESETS.map((p) => ({
  value: p.seconds as number,
  label: p.seconds === 0 ? 'Darhol' : `${p.seconds} s`,
}));

const formatSeconds = (s: number) =>
  s < 60 ? `${s} s` : `${Math.floor(s / 60)} daq${s % 60 ? ` ${s % 60} s` : ''}`;

const isKnownModel = (id: string) => SUPPORTED_MODELS.some((m) => m.id === id);

export const SettingsView: React.FC = () => {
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
    if (!window.confirm("Saqlangan API kalit bu kompyuterdan o'chiriladi. Davom etasizmi?")) return;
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
  const title = NAV.find((n) => n.id === section)!.label;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-paper text-text">
      {/* Navigation */}
      <nav aria-label="Bo'limlar" className="flex w-[216px] flex-shrink-0 flex-col px-3 pb-4 pt-5">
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
                  {label}
                  {id === 'updates' && updateInfo?.status === 'AVAILABLE' && (
                    <span className="ml-auto rounded-full bg-ink px-1.5 text-[11px] font-semibold text-on-ink">yangi</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="tabular mt-auto px-3 text-[12px] text-faint">Versiya {updateInfo?.currentVersion ?? '—'}</p>
      </nav>

      {/* Page */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[620px] px-8 pb-10 pt-6">
            <h1 className="mb-6 font-display text-[24px] font-semibold tracking-[-0.015em]">{title}</h1>

            {section === 'key' && (
              <div className="space-y-7">
                <Group
                  title="API kalit"
                  description="Google AI Studio yoki Vertex AI (Google Cloud) kaliti. Kalit faqat shu kompyuterda, Windows himoyalangan xotirasida saqlanadi."
                >
                  {hasKey && (
                    <Row
                      label="Saqlangan kalit"
                      description={<span className="tabular font-mono text-[12.5px]">{settings?.maskedApiKey}</span>}
                      control={
                        <>
                          <Button size="sm" onClick={() => void handleTest()} busy={isTesting}>
                            Tekshirish
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => void handleClearKey()}>
                            O'chirish
                          </Button>
                        </>
                      }
                    />
                  )}
                  <Row label={hasKey ? 'Boshqa kalit bilan almashtirish' : 'Kalitni kiriting'} htmlFor="api-key">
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
                          placeholder="AIzaSy… yoki AQ.…"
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
                          aria-label={showKey ? 'Kalitni yashirish' : "Kalitni ko'rsatish"}
                          className="absolute right-1 top-1/2 flex h-7 w-8 -translate-y-1/2 items-center justify-center rounded text-faint hover:text-text"
                        >
                          {showKey ? <EyeSlash size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      <Button type="submit" variant="primary" disabled={!apiKeyInput.trim()} busy={isSavingKey}>
                        Saqlash
                      </Button>
                    </form>
                    {startHint && (
                      <p className="mt-2 text-[12.5px] text-warn">Boshlash uchun avval API kalitni kiriting.</p>
                    )}
                    <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
                      Kalit olish:
                      <LinkButton url="https://aistudio.google.com/apikey">Google AI Studio</LinkButton>
                      <LinkButton url="https://console.cloud.google.com/vertex-ai/studio/settings/api-keys">
                        Vertex AI (Google Cloud)
                      </LinkButton>
                    </p>
                  </Row>
                </Group>

                {isTesting && <Notice tone="busy" title="Kalit tekshirilmoqda…" />}
                {!isTesting && testResult?.valid && (
                  <Notice tone="ok" title="Kalit ishlayapti">
                    {testResult.model} {testResult.latencyMs} ms da javob berdi.
                  </Notice>
                )}
                {!isTesting && testResult && !testResult.valid && (
                  <Notice tone="err" title="Kalit ishlamadi">
                    {testResult.error}
                  </Notice>
                )}

                <Group title="Model" description="Javoblarni qaysi Gemini modeli tayyorlaydi.">
                  <div role="radiogroup" aria-label="Model" className="divide-y divide-line">
                    {SUPPORTED_MODELS.map((m) => (
                      <ModelOption
                        key={m.id}
                        selected={selectedModel === m.id}
                        onSelect={() => setSelectedModel(m.id)}
                        name={m.name}
                        description={m.description}
                        recommended={m.id === DEFAULT_GEMINI_MODEL}
                      />
                    ))}
                    <ModelOption
                      selected={selectedModel === 'custom'}
                      onSelect={() => setSelectedModel('custom')}
                      name="Boshqa model"
                      description="Model nomini o'zingiz yozing"
                    >
                      {selectedModel === 'custom' && (
                        <input
                          autoFocus
                          spellCheck={false}
                          placeholder="masalan: gemini-3.8-flash"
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
                <Group title="Ekranni kuzatish" description="Ulangan ekran yoki oyna qanchalik tez-tez tekshiriladi.">
                  <Row
                    label="Avtomatik javob"
                    description="Ekranda savol paydo bo'lsa, so'ramasdan javob beradi."
                    control={<Switch checked={autoAnswerEnabled} onChange={setAutoAnswerEnabled} label="Avtomatik javob" />}
                  />
                  <Row
                    label="Tekshirish oralig'i"
                    description="Ekran necha soniyada bir marta ko'rib chiqiladi."
                    control={<Value>{formatSeconds(intervalSec)}</Value>}
                  >
                    <input
                      type="range"
                      min={2}
                      max={600}
                      step={1}
                      value={intervalSec}
                      aria-label="Tekshirish oralig'i"
                      onChange={(e) => setIntervalSec(Number(e.target.value))}
                      className="mb-3 w-full"
                    />
                    <Choices label="Tekshirish oralig'i" options={INTERVAL_PRESETS} value={intervalSec} onChange={setIntervalSec} />
                  </Row>
                  <Row
                    label="Boshlashdan oldin kutish"
                    description="Ekran ulangandan keyin kerakli oynaga o'tib olishingiz uchun vaqt."
                    control={<Value>{startDelaySec === 0 ? 'Darhol' : `${startDelaySec} s`}</Value>}
                  >
                    <Choices label="Boshlashdan oldin kutish" options={DELAY_PRESETS} value={startDelaySec} onChange={setStartDelaySec} />
                  </Row>
                </Group>

                <Group title="Javob oynasi" description="Ekran ustida turadigan kichik oyna.">
                  <Row label="Shaffoflik" control={<Value>{Math.round(opacity * 100)}%</Value>}>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={opacity}
                      aria-label="Shaffoflik"
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setOpacity(v);
                        void window.electronAPI.setOverlayOpacity(v);
                      }}
                      className="w-full"
                    />
                  </Row>
                  <Row
                    label="Boshqa oynalar ustida turish"
                    description="Oyna har doim ko'rinib turadi, to'liq ekranli ilovalarda ham."
                    control={<Switch checked={alwaysOnTop} onChange={setAlwaysOnTop} label="Boshqa oynalar ustida turish" />}
                  />
                  <Row
                    label="Ko'rsatish va yashirish"
                    description="Istalgan joyda shu tugmalarni bosing."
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
                <Warning size={17} weight="fill" /> Saqlab bo'lmadi: {saveError}
              </span>
            ) : hasKey ? (
              <span className="flex items-center gap-2 text-muted">
                <CheckCircle size={17} weight="fill" className="text-ok" />
                <span className="truncate">
                  Tayyor. Model: <span className="text-text">{modelName}</span>
                </span>
              </span>
            ) : (
              <span className="flex items-center gap-2 text-muted">
                <Warning size={17} weight="fill" className="text-warn" />
                Boshlash uchun API kalit kerak
              </span>
            )}
          </div>
          <span
            aria-live="polite"
            className={`flex items-center gap-1 text-[12.5px] text-muted transition-opacity ${savedFlash ? 'opacity-100' : 'opacity-0'}`}
          >
            <Check size={14} weight="bold" /> Saqlandi
          </span>
          <Button variant="primary" size="lg" onClick={() => void handleStart()} busy={isStarting}>
            {!isStarting && <Play size={16} weight="fill" />}
            Boshlash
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
  children?: React.ReactNode;
}> = ({ selected, onSelect, name, description, recommended, children }) => (
  <div className={`px-4 py-3 transition-colors ${selected ? 'bg-ink/[0.05]' : 'hover:bg-sunken/60'}`}>
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="flex w-full items-center gap-3.5 text-left">
      <Bubble filled={selected} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[13.5px] font-medium text-text">
          {name}
          {recommended && <span className="rounded-full bg-ok/10 px-2 text-[11.5px] font-medium text-ok">Tavsiya etiladi</span>}
        </span>
        <span className="block text-[12.5px] text-muted">{description}</span>
      </span>
    </button>
    {children && <div className="pl-[32px]">{children}</div>}
  </div>
);

const UpdatesPanel: React.FC<{ info: UpdateInfo | null; onInfo: (i: UpdateInfo) => void }> = ({ info, onInfo }) => {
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
              ? `Yangi versiya chiqdi: ${info?.latestVersion}`
              : status === 'NOT_AVAILABLE'
                ? "Sizda eng so'nggi versiya."
                : status === 'DOWNLOADING'
                  ? `Yuklab olinmoqda: ${Math.round(info?.progressPercent ?? 0)}%`
                  : status === 'DOWNLOADED'
                    ? "Yuklab olindi. O'rnatish uchun ilova qayta ishga tushadi."
                    : 'Yangi versiya bor-yo\'qligini tekshiring.'
          }
          control={
            status === 'AVAILABLE' ? (
              <Button variant="primary" size="sm" onClick={() => void window.electronAPI.downloadUpdate()}>
                Yuklab olish
              </Button>
            ) : status === 'DOWNLOADED' ? (
              <Button variant="primary" size="sm" onClick={() => void window.electronAPI.installUpdate()}>
                O'rnatish
              </Button>
            ) : (
              <Button size="sm" onClick={() => void check()} busy={checking || status === 'CHECKING'} disabled={status === 'DOWNLOADING'}>
                Tekshirish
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
        <Notice tone="err" title="Yangilanishni tekshirib bo'lmadi">
          {info?.errorMessage ?? "Internet aloqasini tekshirib, qayta urinib ko'ring."}
        </Notice>
      )}
    </div>
  );
};
