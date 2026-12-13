import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('electron', () => ({
  desktopCapturer: {
    getSources: vi.fn().mockResolvedValue([]),
  },
}));

import { CaptureService } from '@main/services/capture-service';
import { FrameDeduplicator } from '@main/utils/frame-dedup';

describe('Capture Service State Machine & Lifecycle', () => {
  let captureService: CaptureService;
  let dedup: FrameDeduplicator;

  beforeEach(() => {
    dedup = new FrameDeduplicator();
    captureService = new CaptureService(dedup);
  });

  afterEach(() => {
    captureService.destroy();
  });

  it('should initialize in IDLE state with no source selected', () => {
    const state = captureService.getState();
    expect(state.status).toBe('IDLE');
    expect(state.selectedSourceId).toBeNull();
    expect(state.selectedSourceName).toBeNull();
    expect(state.hasFrame).toBe(false);
  });

  it('should reject startCapture with empty sourceId', async () => {
    await expect(captureService.startCapture('')).rejects.toThrow();
  });

  it('should notify subscribers of state changes', () => {
    const states: string[] = [];
    const unsubscribe = captureService.subscribeStateChange((s) => {
      states.push(s.status);
    });

    expect(states).toContain('IDLE');
    unsubscribe();
  });

  it('should disallow pause when not in CAPTURING status', () => {
    expect(captureService.pauseCapture()).toBe(false);
    expect(captureService.getState().status).toBe('IDLE');
  });

  it('should disallow resume when not in PAUSED status', () => {
    expect(captureService.resumeCapture()).toBe(false);
  });

  it('should transition to STOPPED and clear resources on stopCapture', () => {
    // Manually test stop logic
    captureService.stopCapture();
    const state = captureService.getState();
    expect(state.status).toBe('STOPPED');
    expect(state.selectedSourceId).toBeNull();
    expect(state.selectedSourceName).toBeNull();
    expect(state.hasFrame).toBe(false);
  });

  it('should never silently restart capture after being stopped', () => {
    captureService.stopCapture();
    expect(captureService.getState().status).toBe('STOPPED');

    // Attempting to resume a stopped capture must fail
    expect(captureService.resumeCapture()).toBe(false);
    expect(captureService.getState().status).toBe('STOPPED');
  });

  it('should dynamically update interval up to 600s (10 minutes)', () => {
    captureService.setIntervalSec(300); // 5 min
    expect(captureService.getState().sampleIntervalSec).toBe(300);

    captureService.setIntervalSec(600); // 10 min
    expect(captureService.getState().sampleIntervalSec).toBe(600);

    captureService.setIntervalSec(1000); // clamped to 600
    expect(captureService.getState().sampleIntervalSec).toBe(600);
  });
});
