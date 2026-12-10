import { createServer } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import type { ExternalGraphApiStatus } from '../../shared/types.js';
import { createExternalGraphApiServer, type ExternalGraphApiServer } from './externalGraphApiServer.js';

const servers: ExternalGraphApiServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

describe('external Graph API WebSocket server', () => {
  it('authenticates one client and forwards a Graph request', async () => {
    const port = await freePort();
    const statuses: ExternalGraphApiStatus[] = [];
    const execute = vi.fn(async () => ({ id: 'ad-1' }));
    const server = start(port, execute, statuses);
    await waitForStatus(statuses, 'listening');

    const socket = await connect(port);
    socket.send(JSON.stringify({ type: 'authenticate', token: 'AbCdEfGhIjKlMnOpQrStUv' }));
    await expect(nextMessage(socket)).resolves.toMatchObject({ type: 'authenticated', ok: true });
    await waitForStatus(statuses, 'connected');

    socket.send(JSON.stringify({
      type: 'graph-request',
      id: 'request-1',
      method: 'GET',
      url: '/v25.0/ad-1?fields=creative_asset_groups_spec'
    }));
    await expect(nextMessage(socket)).resolves.toEqual({
      type: 'graph-response',
      id: 'request-1',
      ok: true,
      data: { id: 'ad-1' }
    });
    expect(execute).toHaveBeenCalledWith({
      method: 'GET',
      url: '/v25.0/ad-1?fields=creative_asset_groups_spec'
    });
    socket.close();
  });

  it('rejects invalid credentials and a second authenticated client', async () => {
    const port = await freePort();
    const statuses: ExternalGraphApiStatus[] = [];
    start(port, vi.fn(), statuses);
    await waitForStatus(statuses, 'listening');

    const invalid = await connect(port);
    invalid.send(JSON.stringify({ type: 'authenticate', token: 'wrong' }));
    await expect(nextMessage(invalid)).resolves.toMatchObject({ ok: false, error: '认证失败' });

    const first = await connect(port);
    first.send(JSON.stringify({ type: 'authenticate', token: 'AbCdEfGhIjKlMnOpQrStUv' }));
    await nextMessage(first);

    const second = await connect(port);
    second.send(JSON.stringify({ type: 'authenticate', token: 'AbCdEfGhIjKlMnOpQrStUv' }));
    await expect(nextMessage(second)).resolves.toMatchObject({
      ok: false,
      error: '已有外部客户端连接'
    });
    first.close();
    second.close();
  });

  it('listens but rejects handshakes when authentication is not configured', async () => {
    const port = await freePort();
    const statuses: ExternalGraphApiStatus[] = [];
    const server = createExternalGraphApiServer({
      config: { enabled: true, port, token: '' },
      logger: logger(),
      execute: vi.fn(),
      onStatus: (status) => statuses.push(status)
    });
    servers.push(server);
    await waitForStatus(statuses, 'authentication-not-configured');
    await expect(connect(port)).rejects.toThrow(/503/);
  });

  it('reports port conflicts', async () => {
    const port = await freePort();
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(port, '127.0.0.1', resolve));
    try {
      const statuses: ExternalGraphApiStatus[] = [];
      start(port, vi.fn(), statuses);
      await waitForStatus(statuses, 'error');
      expect(statuses.at(-1)?.error).toMatch(/EADDRINUSE/);
    } finally {
      blocker.close();
    }
  });
});

function start(
  port: number,
  execute: (request: { method: 'GET' | 'POST'; url: string }) => Promise<unknown>,
  statuses: ExternalGraphApiStatus[]
): ExternalGraphApiServer {
  const server = createExternalGraphApiServer({
    config: { enabled: true, port, token: 'AbCdEfGhIjKlMnOpQrStUv' },
    logger: logger(),
    execute,
    onStatus: (status) => statuses.push(status)
  });
  servers.push(server);
  return server;
}

function logger() {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn()
  } as never;
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

async function connect(port: number): Promise<WebSocket> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}`);
  await new Promise<void>((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('unexpected-response', (_request, response) => {
      reject(new Error(`WebSocket handshake failed with status ${response.statusCode}`));
    });
    socket.once('error', reject);
  });
  return socket;
}

async function nextMessage(socket: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    socket.once('message', (data) => resolve(JSON.parse(data.toString()) as Record<string, unknown>));
    socket.once('error', reject);
  });
}

async function waitForStatus(
  statuses: ExternalGraphApiStatus[],
  kind: ExternalGraphApiStatus['kind']
): Promise<void> {
  await vi.waitFor(() => expect(statuses.some((status) => status.kind === kind)).toBe(true));
}
