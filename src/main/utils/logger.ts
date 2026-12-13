/**
 * Safe Logger for Main Process
 * Automatically applies redaction to prevent secret leakage in logs
 */

import fs from 'fs';
import path from 'path';
import { redactSensitiveInfo } from '@shared/redaction';

const MAX_LOG_BYTES = 2 * 1024 * 1024;
let logFilePath: string | null = null;

/**
 * Mirrors all log lines into `<dir>/main.log` (rotated to main.old.log past 2 MB).
 */
export function enableFileLogging(dir: string): void {
  try {
    fs.mkdirSync(dir, { recursive: true });
    logFilePath = path.join(dir, 'main.log');
    if (fs.existsSync(logFilePath) && fs.statSync(logFilePath).size > MAX_LOG_BYTES) {
      fs.renameSync(logFilePath, path.join(dir, 'main.old.log'));
    }
  } catch {
    logFilePath = null;
  }
}

export function getLogFilePath(): string | null {
  return logFilePath;
}

function writeToFile(line: string): void {
  if (!logFilePath) return;
  try {
    fs.appendFileSync(logFilePath, line + '\n');
  } catch {
    // Never let logging failures crash the app
  }
}

export class Logger {
  private context: string;

  constructor(context: string) {
    this.context = context;
  }

  info(message: string, ...args: unknown[]): void {
    const formatted = this.format('INFO', message, args);
    console.log(formatted);
  }

  warn(message: string, ...args: unknown[]): void {
    const formatted = this.format('WARN', message, args);
    console.warn(formatted);
  }

  error(message: string, ...args: unknown[]): void {
    const formatted = this.format('ERROR', message, args);
    console.error(formatted);
  }

  debug(message: string, ...args: unknown[]): void {
    if (process.env.NODE_ENV !== 'production' || process.env.DEBUG) {
      const formatted = this.format('DEBUG', message, args);
      console.log(formatted);
    }
  }

  private format(level: string, message: string, args: unknown[]): string {
    const timestamp = new Date().toISOString();
    let sanitizedMessage = redactSensitiveInfo(message);

    if (args.length > 0) {
      const sanitizedArgs = args.map((arg) => {
        if (typeof arg === 'string') {
          return redactSensitiveInfo(arg);
        }
        return redactSensitiveInfo(arg);
      });
      sanitizedMessage += ` ${sanitizedArgs.join(' ')}`;
    }

    const line = `[${timestamp}] [${level}] [${this.context}] ${sanitizedMessage}`;
    writeToFile(line);
    return line;
  }
}

export const createLogger = (context: string) => new Logger(context);
