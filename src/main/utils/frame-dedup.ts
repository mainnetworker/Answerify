/**
 * Frame Deduplication Utility
 * Detects identical and nearly-identical screen frames to save bandwidth, battery, and AI calls.
 */

import { createHash } from 'crypto';

export interface DedupResult {
  isDuplicate: boolean;
  diffRatio: number;
  hash: string;
}

export class FrameDeduplicator {
  private lastHash: string | null = null;
  private lastSamples: number[] | null = null;
  private diffThreshold: number; // 0.0 to 1.0 (e.g. 0.03 = 3% difference)

  /**
   * @param diffThreshold Tolerance ratio below which frames are considered unchanged (default 0.03 = 3%)
   */
  constructor(diffThreshold = 0.03) {
    this.diffThreshold = diffThreshold;
  }

  /**
   * Evaluates an image buffer or base64 string against the previous frame.
   */
  evaluate(bufferOrBase64: Buffer | string): DedupResult {
    const buffer = typeof bufferOrBase64 === 'string'
      ? Buffer.from(bufferOrBase64.replace(/^data:image\/[a-z]+;base64,/, ''), 'base64')
      : bufferOrBase64;

    const hash = createHash('sha256').update(buffer).digest('hex');

    // 1. Identical binary match
    if (this.lastHash && this.lastHash === hash) {
      return {
        isDuplicate: true,
        diffRatio: 0,
        hash,
      };
    }

    // 2. Sampled perceptual comparison
    const currentSamples = this.sampleLuminancePoints(buffer, 128);

    if (!this.lastSamples) {
      this.lastHash = hash;
      this.lastSamples = currentSamples;
      return {
        isDuplicate: false,
        diffRatio: 1.0,
        hash,
      };
    }

    const diffRatio = this.calculateDifference(this.lastSamples, currentSamples);
    const isDuplicate = diffRatio < this.diffThreshold;

    if (!isDuplicate) {
      this.lastHash = hash;
      this.lastSamples = currentSamples;
    }

    return {
      isDuplicate,
      diffRatio,
      hash,
    };
  }

  /**
   * Resets the deduplicator state.
   */
  reset(): void {
    this.lastHash = null;
    this.lastSamples = null;
  }

  /**
   * Sets sensitivity threshold.
   */
  setThreshold(threshold: number): void {
    this.diffThreshold = Math.max(0, Math.min(1, threshold));
  }

  getThreshold(): number {
    return this.diffThreshold;
  }

  /**
   * Samples N points across the buffer for fast luminance/color comparison.
   */
  private sampleLuminancePoints(buffer: Buffer, sampleCount: number): number[] {
    const len = buffer.length;
    if (len === 0) return [];

    const samples: number[] = new Array(sampleCount);
    const step = Math.max(1, Math.floor(len / sampleCount));

    for (let i = 0; i < sampleCount; i++) {
      const idx = Math.min(i * step, len - 1);
      samples[i] = buffer[idx];
    }

    return samples;
  }

  /**
   * Calculates normalized average absolute difference between sample vectors.
   */
  private calculateDifference(samplesA: number[], samplesB: number[]): number {
    const count = Math.min(samplesA.length, samplesB.length);
    if (count === 0) return 1.0;

    let totalDiff = 0;
    for (let i = 0; i < count; i++) {
      totalDiff += Math.abs(samplesA[i] - samplesB[i]);
    }

    // Max possible difference per byte is 255
    return totalDiff / (count * 255);
  }
}
