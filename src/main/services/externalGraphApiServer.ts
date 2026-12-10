import { createHash, timingSafeEqual } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  CustomMetaApiRequest,
  ExternalGraphApiConfig,
  ExternalGraphApiStatus
} from '../../shared/types.js';
import { parseCustomMetaApiRequest } from '../customMetaApiRequestValidation.js';
import type { FileLogger } from './fileLogger.js';

const HOST = '127.0.0.1';
const MAX_MESSAGE_BYTES = 64 * 1024;
const CONNECTION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

interface ExternalGraphApiServerOptions {
  config: ExternalGraphApiConfig | undefined;
  logger: FileLogger;
  execute(request: CustomMetaApiRequest): Promise<unknown>;
  sanitizeError?(error: unknown): string;
  onStatus(status: ExternalGraphApiStatus): void;
}

interface ClientState {
  authenticated: boolean;
  busy: boolean;
}

export interface ExternalGraphApiServer {
  status(): ExternalGraphApiStatus;
  close(): Promise<void>;
}

export function createExternalGraphApiServer(
  options: ExternalGraphApiServerOptions
): ExternalGraphApiServer {
  const config = options.config;
  let currentStatus: ExternalGraphApiStatus = {
    kind: 'disabled',
    port: null,
    error: ''
  };
  let server: WebSocketServer | null = null;
  let authenticatedClient: WebSocket | null = null;
  const clients = new Set<WebSocket>();

  const updateStatus = (status: ExternalGraphApiStatus): void => {
    currentStatus = status;
    options.onStatus(status);
  };

  if (!config?.enabled || !isValidPort(config.port)) {
    updateStatus({ kind: 'disabled', port: null, error: '' });
    return buildController();
  }
  const activeConfig = config;

  const credentialsConfigured = CONNECTION_TOKEN_PATTERN.test(activeConfig.token);
  server = new WebSocketServer({
    host: HOST,
    port: activeConfig.port,
    maxPayload: MAX_MESSAGE_BYTES,
    verifyClient: (_info, done) => {
      if (!credentialsConfigured) {
        done(false, 503, 'External Graph API authentication is not configured');
        return;
      }
      done(true);
    }
  });

  server.on('listening', () => {
    updateStatus({
      kind: credentialsConfigured ? 'listening' : 'authentication-not-configured',
      port: activeConfig.port,
      error: ''
    });
    options.logger.info('Graph API 调试接口已启动', {
      host: HOST,
      port: activeConfig.port,
      authenticationConfigured: credentialsConfigured
    });
  });

  server.on('error', (error) => {
    const message = safeErrorMessage(error);
    updateStatus({ kind: 'error', port: config.port, error: message });
    options.logger.warning('Graph API 调试接口启动失败', {
      host: HOST,
      port: activeConfig.port,
      error: message
    });
  });

  server.on('connection', (socket) => {
    clients.add(socket);
    const state: ClientState = { authenticated: false, busy: false };
    const authenticationTimeout = setTimeout(() => {
      if (!state.authenticated) {
        socket.close(1008, 'Authentication timeout');
      }
    }, 10_000);
    socket.on('message', (data, isBinary) => {
      if (isBinary) {
        sendError(socket, '', '只接受 JSON 文本消息');
        socket.close(1003, 'Text messages only');
        return;
      }
      void handleMessage(socket, state, data.toString());
    });
    socket.on('close', () => {
      clearTimeout(authenticationTimeout);
      clients.delete(socket);
      if (authenticatedClient === socket) {
        authenticatedClient = null;
        updateStatus({ kind: 'listening', port: activeConfig.port, error: '' });
        options.logger.info('Graph API 调试客户端已断开', { port: activeConfig.port });
      }
    });
    socket.on('error', (error) => {
      options.logger.warning('Graph API 调试客户端连接错误', {
        port: activeConfig.port,
        error: safeErrorMessage(error)
      });
    });
  });

  async function handleMessage(socket: WebSocket, state: ClientState, raw: string): Promise<void> {
    const message = parseJsonObject(raw);
    if (!message) {
      sendError(socket, '', '消息必须是 JSON 对象');
      return;
    }

    if (!state.authenticated) {
      if (message.type !== 'authenticate') {
        sendError(socket, '', '请先认证');
        socket.close(1008, 'Authentication required');
        return;
      }
      const token = typeof message.token === 'string' ? message.token : '';
      if (!safeEqual(token, activeConfig.token)) {
        options.logger.warning('Graph API 调试客户端认证失败', { port: activeConfig.port });
        sendError(socket, '', '认证失败');
        socket.close(1008, 'Authentication failed');
        return;
      }
      if (authenticatedClient && authenticatedClient.readyState === WebSocket.OPEN) {
        sendError(socket, '', '已有外部客户端连接');
        socket.close(1008, 'Client already connected');
        return;
      }
      authenticatedClient = socket;
      state.authenticated = true;
      socket.send(JSON.stringify({ type: 'authenticated', ok: true }));
      updateStatus({ kind: 'connected', port: activeConfig.port, error: '' });
      options.logger.info('Graph API 调试客户端已连接', { port: activeConfig.port });
      return;
    }

    const id = typeof message.id === 'string' ? message.id.trim() : '';
    if (message.type !== 'graph-request' || !id) {
      sendError(socket, id, 'Graph API 请求格式无效');
      return;
    }
    if (state.busy) {
      sendError(socket, id, '已有请求执行中');
      return;
    }

    try {
      const request = parseCustomMetaApiRequest({
        method: message.method,
        url: message.url
      });
      state.busy = true;
      const data = await options.execute(request);
      send(socket, { type: 'graph-response', id, ok: true, data });
      options.logger.info('Graph API 调试接口请求完成', { method: request.method });
    } catch (error) {
      const errorMessage = options.sanitizeError?.(error) ?? safeErrorMessage(error);
      sendError(socket, id, errorMessage);
      options.logger.warning('Graph API 调试接口请求失败', {
        method: message.method === 'GET' || message.method === 'POST' ? message.method : 'invalid',
        error: errorMessage
      });
    } finally {
      state.busy = false;
    }
  }

  function buildController(): ExternalGraphApiServer {
    return {
      status: () => currentStatus,
      close: async () => {
        if (!server) return;
        for (const client of clients) {
          client.close(1001, 'Application shutting down');
          client.terminate();
        }
        await new Promise<void>((resolve) => server?.close(() => resolve()));
        server = null;
        authenticatedClient = null;
      }
    };
  }

  return buildController();
}

function safeEqual(left: string, right: string): boolean {
  const leftHash = createHash('sha256').update(left, 'utf8').digest();
  const rightHash = createHash('sha256').update(right, 'utf8').digest();
  return timingSafeEqual(leftHash, rightHash);
}

function isValidPort(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 65535;
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function sendError(socket: WebSocket, id: string, error: string): void {
  send(socket, { type: 'graph-response', id, ok: false, error });
}

function send(socket: WebSocket, value: Record<string, unknown>): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(value));
  }
}

function safeErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
