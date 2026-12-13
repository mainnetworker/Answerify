/**
 * Screen Capture Service
 * Implements permission-gated desktop capture via Electron desktopCapturer.
 * Samples frames locally, detects duplicates, manages lifecycle and ensures clean shutdown.
 */

import { desktopCapturer, NativeImage } from 'electron';
import {
  CaptureSource,
  CaptureStateInfo,
  CaptureStatus,
  SampledFrame,
} from '@shared/types';
import { FrameDeduplicator } from '@main/utils/frame-dedup';
import { createLogger } from '@main/utils/logger';

const logger = createLogger('CaptureService');

export type StateChangeCallback = (state: CaptureStateInfo) => void;
export type FrameSampledCallback = (frame: { timestamp: number; isDuplicate: boolean; previewUrl: string }) => void;

export class CaptureService {
  private status: CaptureStatus = 'IDLE';
  private selectedSourceId: string | null = null;
  private selectedSourceName: string | null = null;
  private deduplicator: FrameDeduplicator;
  private sampleTimer: NodeJS.Timeout | null = null;
  private lastFrame: SampledFrame | null = null;
  private frameCount = 0;
  private duplicateCount = 0;
  private lastSampleTime: number | null = null;
  private missedSampleCount = 0;
  private errorMessage?: string;

  private onStateChangeListeners: Set<StateChangeCallback> = new Set();
  private onFrameSampledListeners: Set<FrameSampledCallback> = new Set();

  private isSampling = false;
  private sampleIntervalMs = 3000;
  private appWindowTitles: Set<string> = new Set(['Answerify', 'Answerify - Settings', 'Answerify - Onboarding']);

  constructor(deduplicator?: FrameDeduplicator) {
    this.deduplicator = deduplicator || new FrameDeduplicator(0.03);
  }

  /**
   * Sets app window titles to exclude from capture source listing.
   */
  setExcludedWindowTitles(titles: string[]): void {
    this.appWindowTitles = new Set(titles);
  }

  /**
   * Discovers available screens and windows for user selection.
   */
  async getSources(): Promise<CaptureSource[]> {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 480, height: 270 },
        fetchWindowIcons: true,
      });

      return sources
        .filter((source) => {
          // Filter out our own overlay and settings windows
          if (this.appWindowTitles.has(source.name)) {
            return false;
          }
          return true;
        })
        .map((source) => ({
          id: source.id,
          name: source.name,
          thumbnail: source.thumbnail.toDataURL(),
          appIcon: source.appIcon ? source.appIcon.toDataURL() : null,
          isScreen: source.id.startsWith('screen:'),
          displayId: source.display_id,
        }));
    } catch (err) {
      logger.error('Failed to enumerate capture sources:', err);
      throw new Error('Could not access desktop capture sources');
    }
  }

  /**
   * Starts capture on the explicitly approved source.
   */
  async startCapture(sourceId: string, intervalSec = 3): Promise<boolean> {
    if (!sourceId) {
      throw new Error('A valid capture source must be provided');
    }

    // Stop any existing active capture before switching
    if (this.sampleTimer) {
      this.clearSamplingTimer();
    }

    this.sampleIntervalMs = Math.max(1000, Math.min(600000, intervalSec * 1000));
    this.status = 'STARTING';
    this.selectedSourceId = sourceId;
    this.errorMessage = undefined;
    this.notifyStateChange();

    try {
      // Verify source exists with resilient fallback
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 200, height: 112 },
      });
      let target = sources.find((s) => s.id === sourceId);

      // Resilient fallback for display ID shifts on Windows
      if (!target && sourceId.startsWith('screen:')) {
        target = sources.find((s) => s.id.startsWith('screen:'));
      }
      if (!target && sources.length > 0) {
        // Match by window ID component or name
        const idParts = sourceId.split(':');
        if (idParts.length >= 2) {
          target = sources.find((s) => s.id.includes(idParts[1]));
        }
      }

      if (!target) {
        this.status = 'ERROR';
        this.errorMessage = 'Selected capture source was not found';
        this.notifyStateChange();
        return false;
      }

      this.selectedSourceId = target.id;
      this.selectedSourceName = target.name;
      this.status = 'CAPTURING';
      this.deduplicator.reset();
      this.notifyStateChange();

      // Immediately capture first frame
      await this.captureNextSample();

      // Begin interval sampling
      this.sampleTimer = setInterval(() => {
        void this.captureNextSample();
      }, this.sampleIntervalMs);

      logger.info(`Capture started for source "${this.selectedSourceName}" (${sourceId})`);
      return true;
    } catch (err) {
      this.status = 'ERROR';
      this.errorMessage = err instanceof Error ? err.message : 'Unknown capture error';
      this.notifyStateChange();
      logger.error('Error starting capture:', err);
      return false;
    }
  }

  /**
   * Pauses frame sampling while keeping the active source.
   */
  pauseCapture(): boolean {
    if (this.status !== 'CAPTURING') {
      return false;
    }
    this.clearSamplingTimer();
    this.status = 'PAUSED';
    this.notifyStateChange();
    logger.info('Capture paused by user');
    return true;
  }

  /**
   * Resumes frame sampling for paused capture.
   */
  resumeCapture(): boolean {
    if (this.status !== 'PAUSED' || !this.selectedSourceId) {
      return false;
    }

    this.status = 'CAPTURING';
    this.notifyStateChange();

    this.sampleTimer = setInterval(() => {
      void this.captureNextSample();
    }, this.sampleIntervalMs);

    logger.info('Capture resumed by user');
    return true;
  }

  /**
   * Stops capture and releases all resources.
   * Will NEVER automatically restart.
   */
  stopCapture(): boolean {
    this.clearSamplingTimer();
    this.status = 'STOPPED';
    this.selectedSourceId = null;
    this.selectedSourceName = null;
    this.lastFrame = null;
    this.isSampling = false;
    this.deduplicator.reset();
    this.notifyStateChange();
    logger.info('Capture stopped and resources released');
    return true;
  }

  /**
   * Dynamically adjusts the auto screenshot timer interval (up to 600s / 10 minutes).
   */
  setIntervalSec(sec: number): void {
    const newIntervalMs = Math.max(1000, Math.min(600000, sec * 1000));
    this.sampleIntervalMs = newIntervalMs;
    if (this.status === 'CAPTURING') {
      this.clearSamplingTimer();
      this.sampleTimer = setInterval(() => {
        void this.captureNextSample();
      }, this.sampleIntervalMs);
    }
    this.notifyStateChange();
    logger.info(`Capture interval updated to ${sec}s (${this.sampleIntervalMs}ms)`);
  }

  /**
   * Retrieves the current capture state.
   */
  getState(): CaptureStateInfo {
    return {
      status: this.status,
      selectedSourceId: this.selectedSourceId,
      selectedSourceName: this.selectedSourceName,
      hasFrame: this.lastFrame !== null,
      lastSampleTime: this.lastSampleTime,
      frameCount: this.frameCount,
      duplicateCount: this.duplicateCount,
      sampleIntervalSec: Math.round(this.sampleIntervalMs / 1000),
      errorMessage: this.errorMessage,
    };
  }

  /**
   * Returns the latest valid sampled frame for Gemini requests.
   */
  getLatestFrame(): SampledFrame | null {
    return this.lastFrame;
  }

  /**
   * Grabs a fresh frame right now (e.g. when the user asks a question) so Gemini
   * sees the current screen instead of a frame up to one interval old.
   * Works while capturing or paused; falls back to the latest frame on failure.
   */
  async captureFreshFrame(): Promise<SampledFrame | null> {
    if ((this.status === 'CAPTURING' || this.status === 'PAUSED') && this.selectedSourceId) {
      await this.captureNextSample(true);
    }
    return this.lastFrame;
  }

  /**
   * Samples a single frame from the active source.
   */
  private async captureNextSample(force = false): Promise<void> {
    if (!this.selectedSourceId || (!force && this.status !== 'CAPTURING')) {
      return;
    }
    // Wait for an in-flight periodic sample instead of dropping a forced request
    while (this.isSampling) {
      if (!force) return;
      await new Promise((r) => setTimeout(r, 50));
    }

    this.isSampling = true;
    try {
      const isScreen = this.selectedSourceId.startsWith('screen:');
      const sources = await desktopCapturer.getSources({
        types: isScreen ? ['screen'] : ['window'],
        thumbnailSize: { width: 1280, height: 720 },
      });

      let source = sources.find((s) => s.id === this.selectedSourceId);
      if (!source && this.selectedSourceId.startsWith('screen:')) {
        source = sources.find((s) => s.id.startsWith('screen:'));
        if (source) {
          this.selectedSourceId = source.id;
        }
      }

      if (!source) {
        this.missedSampleCount++;
        if (this.missedSampleCount >= 3) {
          logger.warn(`Source ${this.selectedSourceId} has disappeared; stopping capture`);
          this.status = 'STOPPED';
          this.errorMessage = 'The captured window or display was closed or disconnected';
          this.clearSamplingTimer();
          this.notifyStateChange();
        }
        return;
      }
      this.missedSampleCount = 0;

      const thumbnail: NativeImage = source.thumbnail;
      const size = thumbnail.getSize();
      if (size.width === 0 || size.height === 0) {
        return;
      }

      // Convert to JPEG for memory efficiency
      const jpegBuffer = thumbnail.toJPEG(80);
      const dedup = this.deduplicator.evaluate(jpegBuffer);

      this.lastSampleTime = Date.now();
      this.frameCount++;

      if (dedup.isDuplicate) {
        this.duplicateCount++;
      }

      const isFirstFrame = this.lastFrame === null;
      this.lastFrame = {
        timestamp: this.lastSampleTime,
        dataUrl: `data:image/jpeg;base64,${jpegBuffer.toString('base64')}`,
        base64: jpegBuffer.toString('base64'),
        width: size.width,
        height: size.height,
        isDuplicate: dedup.isDuplicate,
        hash: dedup.hash,
      };

      // hasFrame flips from false to true: tell the overlay so it attaches screenshots
      if (isFirstFrame) {
        this.notifyStateChange();
      }

      this.notifyFrameSampled({
        timestamp: this.lastSampleTime,
        isDuplicate: dedup.isDuplicate,
        previewUrl: '',
      });
    } catch (err) {
      logger.error('Error during frame sampling:', err);
    } finally {
      this.isSampling = false;
    }
  }

  private clearSamplingTimer(): void {
    if (this.sampleTimer) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }
  }

  subscribeStateChange(cb: StateChangeCallback): () => void {
    this.onStateChangeListeners.add(cb);
    cb(this.getState());
    return () => {
      this.onStateChangeListeners.delete(cb);
    };
  }

  subscribeFrameSampled(cb: FrameSampledCallback): () => void {
    this.onFrameSampledListeners.add(cb);
    return () => {
      this.onFrameSampledListeners.delete(cb);
    };
  }

  private notifyStateChange(): void {
    const state = this.getState();
    for (const listener of this.onStateChangeListeners) {
      try {
        listener(state);
      } catch (err) {
        logger.error('State change listener error:', err);
      }
    }
  }

  private notifyFrameSampled(frame: { timestamp: number; isDuplicate: boolean; previewUrl: string }): void {
    for (const listener of this.onFrameSampledListeners) {
      try {
        listener(frame);
      } catch (err) {
        logger.error('Frame sampled listener error:', err);
      }
    }
  }

  /**
   * Full teardown on app shutdown.
   */
  destroy(): void {
    this.stopCapture();
    this.onStateChangeListeners.clear();
    this.onFrameSampledListeners.clear();
  }
}
