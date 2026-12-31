/**
 * Which wallets a person holds, and the name their rank is kept under.
 *
 * A session carries a person's number. Ranks are recognised by wallet: the
 * owners' list, and census files written before that wallet first signed in. A
 * `per_` person therefore reads their rank through the wallets that are theirs
 * now. A person whose number is an address is ranked by that address and by
 * nothing else, as before there were numbers.
 *
 * Nothing here guesses: when the till does not answer, these functions throw,
 * and the caller refuses.
 */

import { isStoredPersonId } from '@numinia/domain';
import { censusPath, CensusRecordSchema, type GitStateStore } from '@numinia/state';
import { registry, type KeyedPerson } from './registry';

const ADDRESS = /^0x[0-9a-f]{40}$/;
/** The most names the till answers at once. */
const NAMES_MAX = 200;

const isAddress = (name: string): boolean => ADDRESS.test(name);

function readKeyed(value: unknown, names: readonly string[]): readonly KeyedPerson[] {
  const { ok, people } = (value ?? {}) as { ok?: unknown; people?: unknown };
  if (ok !== true || !Array.isArray(people) || people.length !== names.length) {
    throw new Error('The till did not say whose these names are');
  }
  return people.map((entry: KeyedPerson, index) => {
    const sound =
      entry.name === names[index] &&
      (entry.person === null || isStoredPersonId(entry.person)) &&
      entry.wallets.every(isAddress) &&
      Array.isArray(entry.numbered);
    if (!sound) throw new Error('The till answered about somebody else');
    return entry;
  });
}

/** Whom each name (a person's number or a wallet, lower case) belongs to, and their live wallets. */
export async function keysOf(names: readonly string[]): Promise<ReadonlyMap<string, KeyedPerson>> {
  const asked = [...new Set(names)];
  const found = new Map<string, KeyedPerson>();
  for (let from = 0; from < asked.length; from += NAMES_MAX) {
    const page = asked.slice(from, from + NAMES_MAX);
    for (const entry of readKeyed(await registry().personKeys(page), page)) {
      found.set(entry.name, entry);
    }
  }
  return found;
}

/** The wallets whose signature is this person's: the address that is their number, or their live ones. */
export async function signersOf(person: string): Promise<readonly string[]> {
  if (!person.startsWith('per_')) return [person];
  return (await keysOf([person])).get(person)?.wallets ?? [];
}

/** The wallets whose rank is this person's: not one that is somebody else's number. */
export function rankedWallets({ wallets, numbered }: KeyedPerson): readonly string[] {
  return wallets.filter((wallet) => !numbered.includes(wallet));
}

/** What says a rank: the owners' list, and whether the census keeps a file under a name. */
export interface RankBook {
  readonly owners: ReadonlySet<string>;
  readonly has: (name: string) => Promise<boolean>;
}

/** The book of this installation: the owners, and the census when there is one. */
export function rankBook(
  owners: ReadonlySet<string>,
  store: Pick<GitStateStore, 'read'> | null,
): RankBook {
  return {
    owners,
    has: async (name) =>
      store !== null && (await store.read(censusPath(name), CensusRecordSchema)) !== null,
  };
}

async function nameAmong(person: string, wallets: readonly string[], book: RankBook) {
  const owner = [person, ...wallets].find((name) => book.owners.has(name));
  if (owner !== undefined) return owner;
  for (const name of [person, ...wallets]) if (await book.has(name)) return name;
  return person;
}

/**
 * The name each person's rank is read and written under. For a `per_` person:
 * their number or a live wallet of theirs on the owners' list; else their own census file; else
 * the file of the first of their wallets that has one; else their number.
 */
export async function rankNamesOf(
  persons: readonly string[],
  book: RankBook,
): Promise<ReadonlyMap<string, string>> {
  const keyed = await keysOf(persons.filter((person) => person.startsWith('per_')));
  return new Map(
    await Promise.all(
      persons.map(async (person): Promise<[string, string]> => {
        const keys = keyed.get(person);
        return [
          person,
          keys === undefined ? person : await nameAmong(person, rankedWallets(keys), book),
        ];
      }),
    ),
  );
}

/** The owners as people, each once: whoever holds a listed wallet and ranks by it, nobody else. */
export async function ownersAsPersons(owners: ReadonlySet<string>): Promise<readonly string[]> {
  const holders = [...(await keysOf([...owners])).values()].flatMap(({ person }) => person ?? []);
  const names = await rankNamesOf(holders, rankBook(owners, null));
  return [...names].flatMap(([person, name]) => (owners.has(name) ? [person] : []));
}

/** `rankNamesOf` for one person. */
export async function rankNameOf(person: string, book: RankBook): Promise<string> {
  return (await rankNamesOf([person], book)).get(person) ?? person;
}

/**
 * The rank name of someone typed in: a wallet stands for whoever holds it. A
 * wallet on the owners' list stands for itself, so no link can lower it.
 */
export async function typedRankName(typed: string, book: RankBook): Promise<string> {
  if (book.owners.has(typed)) return typed;
  const person = (await keysOf([typed])).get(typed)?.person ?? typed;
  return rankNameOf(person, book);
}
