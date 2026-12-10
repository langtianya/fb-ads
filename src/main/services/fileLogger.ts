import 'source-map-support/register';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync
} from 'node:fs';
import { dirname, join } from 'node:path';

export const DEFAULT_MAX_FILE_BYTES = 100 * 1024 * 1024;
export const DEFAULT_MAX_FILES = 5;

type FileLogLevel = 'info' | 'warning' | 'error';

export interface FileLogger {
  info(message: unknown, details?: unknown): void;
  warning(message: unknown, details?: unknown): void;
  error(message: unknown, details?: unknown): void;
}

interface LogDirectoryOptions {
  packaged: boolean;
  execPath: string;
  cwd: string;
}

interface FileLoggerOptions {
  logDirectory: string;
  maxFileBytes?: number;
  maxFiles?: number;
  captureLocation?: () => string;
}

const SENSITIVE_KEY = /^(?:access[_-]?token|token|app[_-]?secret|secret|password|authorization|cookie)$/i;
const SENSITIVE_TEXT_KEY =
  /(["']?\b(?:access[_-]?token|token|app[_-]?secret|secret|password|authorization|cookie)\b["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi;
const BEARER_TOKEN = /\bBearer\s+[^\s"',;]+/gi;

export function resolveLogDirectory(options: LogDirectoryOptions): string {
  return options.packaged
    ? join(dirname(options.execPath), 'logs')
    : join(options.cwd, 'logs');
}

export function redactSensitive(value: unknown): unknown {
  return redactValue(value, new WeakSet<object>());
}

export function createFileLogger(options: FileLoggerOptions): FileLogger {
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const captureLocation = options.captureLocation ?? captureCallerLocation;
  initializeLogFiles(options.logDirectory);

  const write = (level: FileLogLevel, message: unknown, details?: unknown): void => {
    try {
      mkdirSync(options.logDirectory, { recursive: true });
      const line = formatLogLine(level, message, details, captureLocation());
      appendWithRotation(join(options.logDirectory, 'combined.log'), line, maxFileBytes, maxFiles);
      if (level === 'error') {
        appendWithRotation(join(options.logDirectory, 'error.log'), line, maxFileBytes, maxFiles);
      }
    } catch (error) {
      console.error('写入应用日志失败:', error);
    }
  };

  return {
    info: (message, details) => write('info', message, details),
    warning: (message, details) => write('warning', message, details),
    error: (message, details) => write('error', message, details)
  };
}

function initializeLogFiles(logDirectory: string): void {
  try {
    mkdirSync(logDirectory, { recursive: true });
    appendFileSync(join(logDirectory, 'combined.log'), '', 'utf8');
    appendFileSync(join(logDirectory, 'error.log'), '', 'utf8');
  } catch (error) {
    console.error('初始化应用日志失败:', error);
  }
}

export function captureCallerLocation(): string {
  const stack = new Error().stack;
  if (!stack) {
    return '';
  }

  for (const line of stack.split('\n').slice(1)) {
    if (
      line.includes('node_modules') ||
      line.includes('node:internal') ||
      /fileLogger\.(?:ts|js):\d+/.test(line)
    ) {
      continue;
    }

    const location = readTypeScriptLocation(line);
    if (location) {
      return location;
    }
  }

  return '';
}

function formatLogLine(level: FileLogLevel, message: unknown, details: unknown, location: string): string {
  const timestamp = formatTimestamp(new Date());
  const locationPart = location ? ` [${location}]` : '';
  const messagePart = formatMessage(message);
  const detailsPart = details === undefined ? '' : ` ${serialize(redactSensitive(details))}`;
  return `${timestamp} [${level.toUpperCase()}]${locationPart} ${messagePart}${detailsPart}\n`;
}

function formatMessage(message: unknown): string {
  if (message instanceof Error) {
    const stack = message.stack && message.stack !== message.message
      ? `\n${message.stack}`
      : '';
    return String(redactSensitive(`${message.message}${stack}`));
  }
  if (typeof message === 'string') {
    return String(redactSensitive(message));
  }
  return serialize(redactSensitive(message));
}

function redactValue(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') {
    return redactText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, seen));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }

  seen.add(value);
  const redacted: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    redacted[key] = SENSITIVE_KEY.test(key)
      ? '[REDACTED]'
      : redactValue(item, seen);
  }
  seen.delete(value);
  return redacted;
}

function redactText(value: string): string {
  return value
    .replace(BEARER_TOKEN, 'Bearer [REDACTED]')
    .replace(SENSITIVE_TEXT_KEY, '$1[REDACTED]');
}

function serialize(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function appendWithRotation(filePath: string, line: string, maxFileBytes: number, maxFiles: number): void {
  const nextBytes = Buffer.byteLength(line);
  if (existsSync(filePath) && statSync(filePath).size + nextBytes > maxFileBytes) {
    try {
      rotate(filePath, maxFiles);
    } catch (error) {
      console.error('轮转应用日志失败:', error);
    }
  }
  appendFileSync(filePath, line, 'utf8');
}

function rotate(filePath: string, maxFiles: number): void {
  if (maxFiles <= 1) {
    rmSync(filePath, { force: true });
    return;
  }

  const lastArchive = `${filePath}.${maxFiles - 1}`;
  rmSync(lastArchive, { force: true });
  for (let index = maxFiles - 2; index >= 1; index -= 1) {
    const source = `${filePath}.${index}`;
    if (!existsSync(source)) {
      continue;
    }
    renameSync(source, `${filePath}.${index + 1}`);
  }
  renameSync(filePath, `${filePath}.1`);
}

function formatTimestamp(date: Date): string {
  const pad = (value: number, length = 2) => String(value).padStart(length, '0');
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  ].join(' ');
}

function readTypeScriptLocation(stackLine: string): string {
  const match = stackLine.match(/\(?((?:[A-Za-z]:)?[^()]+?\.(?:ts|tsx)):(\d+):\d+\)?$/);
  if (!match?.[1] || !match[2]) {
    return '';
  }

  const normalized = match[1].replace(/\\/g, '/');
  const sourceIndex = normalized.lastIndexOf('/src/');
  if (sourceIndex >= 0) {
    return `${normalized.slice(sourceIndex + 1)}:${match[2]}`;
  }
  if (normalized.startsWith('src/')) {
    return `${normalized}:${match[2]}`;
  }
  return '';
}
