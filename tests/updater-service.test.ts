import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UpdaterService } from '@main/services/updater-service';

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getVersion: () => '1.0.0',
  },
}));

vi.mock('electron-updater', () => {
  const listeners: Record<string, ((...args: unknown[]) => void)[]> = {};
  return {
    autoUpdater: {
      autoDownload: false,
      autoInstallOnAppQuit: true,
      on: (event: string, callback: (...args: unknown[]) => void) => {
        if (!listeners[event]) listeners[event] = [];
        listeners[event].push(callback);
      },
      checkForUpdates: vi.fn().mockResolvedValue({}),
      downloadUpdate: vi.fn().mockResolvedValue({}),
      quitAndInstall: vi.fn(),
      emit: (event: string, ...args: unknown[]) => {
        listeners[event]?.forEach((cb) => cb(...args));
      },
    },
  };
});

describe('UpdaterService', () => {
  let updaterService: UpdaterService;

  beforeEach(() => {
    vi.clearAllMocks();
    updaterService = new UpdaterService();
  });

  it('should initialize with IDLE status and current version', () => {
    const status = updaterService.getStatus();
    expect(status.status).toBe('IDLE');
    expect(status.currentVersion).toBe('1.0.0');
    expect(status.errorMessage).toBeUndefined();
  });

  it('should notify subscribers when status changes', async () => {
    const listener = vi.fn();
    const unsub = updaterService.subscribe(listener);

    // Initial status delivered on subscription
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ status: 'IDLE' }));

    const result = await updaterService.checkForUpdates();
    expect(result.status).toBe('NOT_AVAILABLE');
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ status: 'NOT_AVAILABLE' }));

    unsub();
  });

  it('should reject downloadUpdate when no update is available', async () => {
    const success = await updaterService.downloadUpdate();
    expect(success).toBe(false);
  });
});
