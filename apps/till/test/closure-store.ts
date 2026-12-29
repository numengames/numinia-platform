import type { ClosureStore } from '../src/lib/restore';

/** A paginated test journal with storage independent of the SQL database. */
export class FakeKv implements ClosureStore {
  readonly entries = new Map<string, unknown>();
  async put(key: string, _value: string, options: { metadata: unknown }): Promise<void> {
    this.entries.set(key, options.metadata);
  }
  async list(options: { prefix: string; cursor?: string }) {
    const names = [...this.entries.keys()].filter((name) => name.startsWith(options.prefix)).sort();
    const start = options.cursor === undefined ? 0 : Number(options.cursor);
    const page = names.slice(start, start + 2);
    const done = start + 2 >= names.length;
    return {
      keys: page.map((name) => ({ name, metadata: this.entries.get(name) })),
      list_complete: done,
      ...(done ? {} : { cursor: String(start + 2) }),
    };
  }
}
