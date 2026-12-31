/**
 * A throwaway wallet for tests. Keys are random per call and never written
 * down; the login text is the vendor's own, as the door signs it.
 */
import { signLoginPayload, type LoginPayload } from 'thirdweb/auth';
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts';

export type LoginMessageFields = LoginPayload;

/** A wallet of its own: a random key. */
export function testAccount(): PrivateKeyAccount {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return privateKeyToAccount(
    `0x${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`,
  );
}

/** What the door does with a challenge: sign its text. */
export async function signLogin(args: {
  readonly payload: LoginMessageFields;
  readonly account: PrivateKeyAccount;
}): Promise<{ signature: string; payload: LoginMessageFields }> {
  return signLoginPayload({ payload: args.payload, account: args.account as never });
}
