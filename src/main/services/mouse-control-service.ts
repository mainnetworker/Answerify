/**
 * Mouse Control Service
 * AI-driven autonomous mouse control: screenshot → Gemini → screen coordinates → click.
 * Uses @jitsi/robotjs for low-level OS mouse manipulation.
 */

import { screen } from 'electron';
import { createLogger } from '@main/utils/logger';

const logger = createLogger('MouseControlService');

// Lazily require robotjs to avoid load-time crashes if native binding isn't ready
// eslint-disable-next-line @typescript-eslint/no-var-requires
let robot: typeof import('@jitsi/robotjs') | null = null;
function getRobot() {
  if (!robot) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      robot = require('@jitsi/robotjs');
    } catch (err) {
      logger.error('Failed to load @jitsi/robotjs:', err);
      throw new Error('Mouse control library could not be loaded. Make sure the app was compiled with native modules.');
    }
  }
  return robot!;
}

export interface MouseMovePayload {
  /** Normalized X coordinate in [0, 1] range relative to primary display */
  xNorm?: number;
  /** Normalized Y coordinate in [0, 1] range relative to primary display */
  yNorm?: number;
  /** Optional: absolute pixel X (overrides xNorm if provided) */
  x?: number;
  /** Optional: absolute pixel Y (overrides yNorm if provided) */
  y?: number;
  /** Whether to perform a left click after moving */
  click?: boolean;
  /** Delay in ms before clicking (default: 80) */
  clickDelayMs?: number;
}

export interface MouseControlResult {
  success: boolean;
  x: number;
  y: number;
  clicked: boolean;
  error?: string;
}

export class MouseControlService {
  /**
   * Moves the OS mouse cursor to the given position.
   * Accepts either normalized [0,1] coords or absolute pixel coords.
   * Optionally performs a left-click after moving.
   */
  async moveTo(payload: MouseMovePayload): Promise<MouseControlResult> {
    const rb = getRobot();

    const { width, height } = screen.getPrimaryDisplay().size;

    // Resolve target pixel coordinates
    let targetX: number;
    let targetY: number;

    if (typeof payload.x === 'number' && typeof payload.y === 'number') {
      targetX = Math.round(payload.x);
      targetY = Math.round(payload.y);
    } else {
      const xNorm = Math.max(0, Math.min(1, payload.xNorm ?? 0.5));
      const yNorm = Math.max(0, Math.min(1, payload.yNorm ?? 0.5));
      targetX = Math.round(xNorm * width);
      targetY = Math.round(yNorm * height);
    }

    // Clamp to screen bounds
    targetX = Math.max(0, Math.min(targetX, width - 1));
    targetY = Math.max(0, Math.min(targetY, height - 1));

    logger.info(`Moving mouse → (${targetX}, ${targetY}) on ${width}×${height} display`);

    try {
      rb.moveMouse(targetX, targetY);

      let clicked = false;
      if (payload.click) {
        const delay = payload.clickDelayMs ?? 80;
        if (delay > 0) {
          await new Promise<void>((r) => setTimeout(r, delay));
        }
        rb.mouseClick('left');
        clicked = true;
        logger.info(`Left-click performed at (${targetX}, ${targetY})`);
      }

      return { success: true, x: targetX, y: targetY, clicked };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('Mouse move/click failed:', msg);
      return { success: false, x: targetX, y: targetY, clicked: false, error: msg };
    }
  }

  /**
   * Returns the current mouse cursor position in pixels.
   */
  getPosition(): { x: number; y: number } {
    return getRobot().getMousePos();
  }

  /**
   * Scrolls the mouse wheel at the current position.
   * @param direction 'up' | 'down'
   * @param steps Number of scroll ticks (default: 3)
   */
  scroll(direction: 'up' | 'down', steps = 3): void {
    const rb = getRobot();
    rb.scrollMouse(0, direction === 'up' ? -steps : steps);
    logger.info(`Scroll ${direction} × ${steps}`);
  }
}
