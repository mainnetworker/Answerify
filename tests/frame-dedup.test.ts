import { describe, it, expect, beforeEach } from 'vitest';
import { FrameDeduplicator } from '@main/utils/frame-dedup';

describe('Frame Deduplicator', () => {
  let dedup: FrameDeduplicator;

  beforeEach(() => {
    dedup = new FrameDeduplicator(0.03); // 3% tolerance
  });

  it('should mark first frame as non-duplicate', () => {
    const buffer = Buffer.alloc(1000, 120);
    const result = dedup.evaluate(buffer);

    expect(result.isDuplicate).toBe(false);
    expect(result.diffRatio).toBe(1.0);
    expect(result.hash).toBeDefined();
  });

  it('should mark identical subsequent buffers as duplicate with diffRatio 0', () => {
    const buffer = Buffer.alloc(1000, 120);
    dedup.evaluate(buffer);

    const second = dedup.evaluate(buffer);
    expect(second.isDuplicate).toBe(true);
    expect(second.diffRatio).toBe(0);
  });

  it('should detect significant changes as non-duplicate', () => {
    const frameA = Buffer.alloc(1000, 50);
    const frameB = Buffer.alloc(1000, 200);

    dedup.evaluate(frameA);
    const result = dedup.evaluate(frameB);

    expect(result.isDuplicate).toBe(false);
    expect(result.diffRatio).toBeGreaterThan(0.03);
  });

  it('should tolerate minor noise below threshold as duplicate', () => {
    // 1000 bytes with tiny variance (e.g. only 2 bytes changed slightly)
    const frameA = Buffer.alloc(1000, 100);
    const frameB = Buffer.from(frameA);
    frameB[10] = 102;
    frameB[20] = 101;

    dedup.evaluate(frameA);
    const result = dedup.evaluate(frameB);

    expect(result.isDuplicate).toBe(true);
    expect(result.diffRatio).toBeLessThan(0.03);
  });

  it('should clear state on reset', () => {
    const buffer = Buffer.alloc(500, 80);
    dedup.evaluate(buffer);

    dedup.reset();
    const resultAfterReset = dedup.evaluate(buffer);
    expect(resultAfterReset.isDuplicate).toBe(false);
  });

  it('should support dynamic threshold updates', () => {
    dedup.setThreshold(0.01);
    expect(dedup.getThreshold()).toBe(0.01);

    dedup.setThreshold(-0.5);
    expect(dedup.getThreshold()).toBe(0);

    dedup.setThreshold(1.5);
    expect(dedup.getThreshold()).toBe(1.0);
  });
});
