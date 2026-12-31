/** An optional wake-up signal only; the server remains the source of identity. */
export function sessionChannel(): BroadcastChannel | undefined {
  try {
    return new BroadcastChannel('numinia:session');
  } catch {
    return undefined;
  }
}

/** After a confirmed sign-in or sign-out: the other tabs ask the server again. */
export function wakeOtherTabs(): void {
  const channel = sessionChannel();
  channel?.postMessage(null);
  channel?.close();
}
