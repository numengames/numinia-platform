import { open } from "node:fs/promises";

/** Before the first append or after a failed write, isolate an unterminated tail.
 * It may be a valid record missing only its LF. Reuse the existing file's size without scanning it. */
export async function separadorJsonl(file: string, onSize?: (bytes: number) => void): Promise<string> {
  let fh;
  try { fh = await open(file, "r"); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return ""; throw e; }
  try {
    const { size } = await fh.stat();
    onSize?.(size);
    if (!size) return "";
    const last = Buffer.alloc(1);
    await fh.read(last, 0, 1, size - 1);
    return last[0] === 0x0a ? "" : "\n";
  } finally { await fh.close(); }
}
