import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AGENT_CHAT_MAX_TEXT,
  agentChatEnabled,
  agentChatOrigin,
  answerAgentChat,
} from '../agentes-chat';

const ENV = { AGENTES_CHAT_LOCAL: 'http://127.0.0.1:8816/' };
const post = (
  body: unknown,
  headers: Record<string, string> = { 'content-type': 'application/json' },
): Request =>
  new Request('http://127.0.0.1:4321/api/agentes/hablar', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const MESSAGE = { community: 'numen-games', agent: 'procyon', text: '  Hola, ¿quién eres?  ' };
const said = (texto: unknown, ms: unknown = 4321): Response =>
  Response.json({ texto, sesion: 'local-1', ms });
const json = async (response: Response): Promise<Record<string, unknown>> =>
  (await response.json()) as Record<string, unknown>;

afterEach(() => vi.unstubAllGlobals());

describe('the two switches of an install', () => {
  it('draws the chat box only when the install says «1»', () => {
    expect(agentChatEnabled('1')).toBe(true);
    expect(agentChatEnabled(' 1 ')).toBe(true);
    for (const off of [undefined, '', '0', 'true', 'yes'])
      expect(agentChatEnabled(off)).toBe(false);
  });

  it('has a chat door only for a loopback service', () => {
    expect(agentChatOrigin(ENV)).toBe('http://127.0.0.1:8816');
    expect(agentChatOrigin({ AGENTES_CHAT_LOCAL: 'http://localhost:9000' })).toBe(
      'http://localhost:9000',
    );
    for (const away of [
      undefined,
      '',
      'https://example.com',
      'http://192.168.1.4:8816',
      'http://127.0.0.1:8816/x',
    ]) {
      expect(agentChatOrigin({ AGENTES_CHAT_LOCAL: away })).toBeNull();
    }
  });
});

describe('POST /api/agentes/hablar', () => {
  it('does not exist without a chat service: a 404 that asks nobody and sends nothing', async () => {
    const fetcher = vi.fn();
    const person = vi.fn();
    for (const env of [{}, { AGENTES_CHAT_LOCAL: 'https://example.com' }]) {
      const response = await answerAgentChat({ env, request: post(MESSAGE), person, fetcher });
      expect(response.status).toBe(404);
      expect(await json(response)).toEqual({ error: 'not-found' });
    }
    expect(fetcher).not.toHaveBeenCalled();
    expect(person).not.toHaveBeenCalled();
  });

  it('wants JSON, and from this origin (a page elsewhere cannot make the person talk)', async () => {
    const fetcher = vi.fn();
    const person = vi.fn();
    const plain = await answerAgentChat({
      env: ENV,
      request: post(JSON.stringify(MESSAGE), { 'content-type': 'text/plain' }),
      person,
      fetcher,
    });
    expect(plain.status).toBe(415);
    const none = await answerAgentChat({ env: ENV, request: post(MESSAGE, {}), person, fetcher });
    expect(none.status).toBe(415);
    const cross = await answerAgentChat({
      env: ENV,
      request: post(MESSAGE, {
        'content-type': 'application/json',
        'sec-fetch-site': 'cross-site',
      }),
      person,
      fetcher,
    });
    expect(cross.status).toBe(403);
    const same = await answerAgentChat({
      env: ENV,
      request: post(MESSAGE, {
        'content-type': 'Application/JSON; charset=utf-8',
        'sec-fetch-site': 'same-origin',
      }),
      person: async () => undefined,
      fetcher: async () => said('Hola.'),
    });
    expect(same.status).toBe(200);
    expect(fetcher).not.toHaveBeenCalled();
    expect(person).not.toHaveBeenCalled();
  });

  it('refuses what is not a short message with plain ids', async () => {
    const fetcher = vi.fn();
    const person = async (): Promise<string | undefined> => undefined;
    const bad: unknown[] = [
      'not json',
      'null',
      '7',
      '[]',
      {},
      { ...MESSAGE, agent: '../x' },
      { ...MESSAGE, agent: 'Procyon' },
      { ...MESSAGE, agent: '' },
      { ...MESSAGE, agent: 7 },
      { ...MESSAGE, community: '../..' },
      { ...MESSAGE, community: 'a'.repeat(41) },
      { ...MESSAGE, community: undefined },
      { ...MESSAGE, text: undefined },
      { ...MESSAGE, text: 7 },
      { ...MESSAGE, text: '   ' },
      { ...MESSAGE, text: 'x'.repeat(AGENT_CHAT_MAX_TEXT + 1) },
      { ...MESSAGE, text: 'x'.repeat(5000) },
    ];
    for (const body of bad) {
      const response = await answerAgentChat({ env: ENV, request: post(body), person, fetcher });
      expect(response.status, JSON.stringify(body).slice(0, 60)).toBe(400);
      expect(await json(response)).toEqual({ error: 'message' });
    }
    expect(fetcher).not.toHaveBeenCalled();
    const longest = { ...MESSAGE, text: 'x'.repeat(AGENT_CHAT_MAX_TEXT) };
    const ok = await answerAgentChat({
      env: ENV,
      request: post(longest),
      person,
      fetcher: async () => said('Sí.'),
    });
    expect(ok.status).toBe(200);
  });

  it('passes the message to the service and gives back its answer, with the name the person publishes', async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => said('Soy Procyon.'));
    const response = await answerAgentChat({
      env: ENV,
      request: post(MESSAGE),
      person: async () => ` ${'N'.repeat(80)} `,
      fetcher,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await json(response)).toEqual({ text: 'Soy Procyon.', ms: 4321 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:8816/hablar');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      comunidad: 'numen-games',
      agente: 'procyon',
      texto: 'Hola, ¿quién eres?',
      persona: 'N'.repeat(60),
    });
  });

  it('names nobody when the person publishes no name: the service has its default', async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => said('Hola.', 'slow'));
    for (const person of [undefined, '', '   ']) {
      const response = await answerAgentChat({
        env: ENV,
        request: post(MESSAGE),
        person: async () => person,
        fetcher,
      });
      expect(await json(response)).toEqual({ text: 'Hola.', ms: null });
    }
    for (const call of fetcher.mock.calls) {
      expect(JSON.parse((call[1] as RequestInit).body as string)).toEqual({
        comunidad: 'numen-games',
        agente: 'procyon',
        texto: 'Hola, ¿quién eres?',
      });
    }
  });

  it('says what went wrong in the words the page knows', async () => {
    const person = async (): Promise<string | undefined> => undefined;
    const ask = async (service: () => Promise<Response>) =>
      answerAgentChat({ env: ENV, request: post(MESSAGE), person, fetcher: service });
    const busy = await ask(async () => Response.json({ error: 'ocupado' }, { status: 429 }));
    expect([busy.status, await json(busy)]).toEqual([429, { error: 'busy' }]);
    const unknown = await ask(async () => Response.json({ error: 'agente' }, { status: 404 }));
    expect([unknown.status, await json(unknown)]).toEqual([404, { error: 'agent' }]);
    for (const service of [
      async () => Response.json({ error: 'hermes' }, { status: 502 }),
      async () => new Response('not json', { status: 200 }),
      async () => said(''),
      async () => said(42),
      async () => {
        throw new Error('connection refused');
      },
    ]) {
      const down = await ask(service);
      expect([down.status, await json(down)]).toEqual([502, { error: 'unavailable' }]);
    }
  });

  it('uses the platform fetch when none is handed in', async () => {
    const platform = vi.fn(async (_url: string, _init: RequestInit) => said('Desde fetch.'));
    vi.stubGlobal('fetch', platform);
    const response = await answerAgentChat({
      env: ENV,
      request: post(MESSAGE),
      person: async () => undefined,
    });
    expect(await json(response)).toEqual({ text: 'Desde fetch.', ms: 4321 });
    expect(platform).toHaveBeenCalledTimes(1);
    expect((platform.mock.calls[0] as [string, RequestInit])[1].signal).toBeInstanceOf(AbortSignal);
  });
});
