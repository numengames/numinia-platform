import { z } from './validation';

const sessionsPath = '/api/auth/sessions';
const publicId = /^[a-f0-9]{32}$/;

/** Account controls never announce a change before a confirmed response. */
const privateRequest = {
  credentials: 'same-origin',
  cache: 'no-store',
  redirect: 'error',
} as const;

export class StaleSession extends Error {}

async function post(path: string, payload?: object): Promise<void> {
  const response = await fetch(path, {
    ...privateRequest,
    method: 'POST',
    ...(payload && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  });
  if (path === sessionsPath && (response.status === 409 || response.status === 401)) {
    throw new StaleSession('Session changed');
  }
  const result = (await response.json()) as { ok?: unknown } | null;
  if (response.status !== 200 || result?.ok !== true) throw new Error('Change not confirmed');
}

const seconds = z.number().int().nonnegative().max(8_640_000_000_000);
const session = z
  .object({
    id: z.string().regex(publicId),
    device: z.string().trim().min(1).max(64),
    issuedAt: seconds,
    expiresAt: seconds,
    current: z.boolean(),
  })
  .refine((row) => row.issuedAt < row.expiresAt && row.expiresAt - row.issuedAt <= 60 * 60);
export type DeviceSession = z.infer<typeof session>;

export async function listDevices(): Promise<DeviceSession[]> {
  const response = await fetch(sessionsPath, privateRequest);
  const body: unknown = await response.json();
  if (response.status !== 200) throw new Error('Sessions unavailable');
  const { sessions } = z.object({ sessions: z.array(session) }).parse(body);
  if (
    sessions.filter((row) => row.current).length !== 1 ||
    new Set(sessions.map((row) => row.id)).size !== sessions.length
  ) {
    throw new Error('Ambiguous device list');
  }
  return sessions;
}

/** Bind the action to the list on screen, not a fresh read of a possibly different account. */
export async function revokeDevice(
  device: DeviceSession | 'others',
  currentId: string,
): Promise<void> {
  if (
    !publicId.test(currentId) ||
    (device !== 'others' &&
      (device.current || device.id === currentId || !publicId.test(device.id)))
  ) {
    throw new Error('Expected another device');
  }
  await post(sessionsPath, { target: device === 'others' ? device : device.id, currentId });
}
