// pedir-fuera — the ONE way this server asks for an address somebody else wrote (a web screen, the community's norms).
// Such an address must never reach the machine itself or the network around it, so:
//   - the check is on the IP, at the moment of connecting: the socket gets its address from our `lookup`, which hands over
//     only public ones. There is no second DNS question in between, so a name that changes its answer gains nothing;
//   - redirects are followed by hand: `valida` sees every hop before it is asked, and every hop goes through that same lookup;
//   - time and size caps are the caller's (`ms` per hop or in total, `maximo` bytes once decompressed).
// Loopback is reachable only with `loopback: true` (tests and QA worlds: MOTOR_PEDIR_LOOPBACK=1); private networks, never.
// Node's fetch takes no lookup, hence node:http(s). Calls to a fixed address with a key (cerebro.ts, pase-org.ts) do not come
// through here: they follow no redirect at all. test/pedir-fuera.test.ts holds the reviewed list of every way out.
import { lookup as dnsLookup } from "node:dns";
import type { LookupAddress } from "node:dns";
import { request as pedirHttp } from "node:http";
import type { IncomingMessage, RequestOptions } from "node:http";
import { request as pedirHttps } from "node:https";
import { BlockList, isIP, isIPv4 } from "node:net";
import type { LookupFunction } from "node:net";
import { pipeline } from "node:stream";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

// IANA special-purpose registries, plus 168.63.129.16 (a cloud's own metadata service on a public-looking address)
const NO4 = new BlockList();
for (const [red, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4], ["168.63.129.16", 32]] as const) NO4.addSubnet(red, bits);

/** The eight 16-bit groups of an IPv6 address (`::` and a dotted tail allowed), or null (a zone id is never public). */
function grupos(ip: string): number[] | null {
  if (isIP(ip) !== 6 || ip.includes("%")) return null;
  const cola = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  const s = cola ? `${cola[1]}${(Number(cola[2]) * 256 + Number(cola[3])).toString(16)}:${(Number(cola[4]) * 256 + Number(cola[5])).toString(16)}` : ip;
  const [a, b] = s.split("::"), n = (t: string | undefined) => (t ? t.split(":").map((g) => parseInt(g, 16)) : []);
  const izq = n(a), der = n(b);
  return b === undefined ? izq : [...izq, ...Array<number>(8 - izq.length - der.length).fill(0), ...der];
}
const v4De = (alto: number, bajo: number) => `${alto >> 8}.${alto & 255}.${bajo >> 8}.${bajo & 255}`;
/** The IPv4 address an IPv6 one stands for (mapped, NAT64, 6to4): it is judged by that one. */
function v4Dentro(g: number[]): string | null {
  const cero = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (cero(5) && g[5] === 0xffff) return v4De(g[6], g[7]);
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return v4De(g[6], g[7]);
  return g[0] === 0x2002 ? v4De(g[1], g[2]) : null;
}

/** Is this IP on the public internet? Anything that is not clearly so is «no». */
export function esPublica(ip: string): boolean {
  if (isIPv4(ip)) return !NO4.check(ip);
  const g = grupos(ip);
  if (!g) return false;
  const v4 = v4Dentro(g);
  if (v4) return !NO4.check(v4);
  if ((g[0] & 0xe000) !== 0x2000) return false;                       // only 2000::/3 is global unicast
  if (g[0] === 0x2001 && (g[1] < 0x200 || g[1] === 0xdb8)) return false; // 2001::/23 (Teredo, ORCHID…) and documentation
  return !(g[0] === 0x3fff && g[1] < 0x1000);                         // 3fff::/20, documentation
}
/** 127.0.0.0/8, ::1 and the same written inside IPv6. */
export function esLoopback(ip: string): boolean {
  if (isIPv4(ip)) return ip.startsWith("127.");
  const g = grupos(ip);
  return !!g && (g.slice(0, 7).every((x) => x === 0) && g[7] === 1 || !!v4Dentro(g)?.startsWith("127."));
}

export type Resolver = (host: string, o: { all: true; family?: number; hints?: number }, cb: (e: Error | null, dirs: LookupAddress[]) => void) => void;
export type OpcionesPedir = {
  accept: string;
  /** ms allowed: for each hop, or with `total` for everything, the body included */
  ms: number; total?: boolean;
  /** redirects followed at most */
  saltos: number;
  /** why this hop is not allowed, or "" (asked before connecting to it; the first address is the caller's to check) */
  valida(url: string): string;
  /** bytes of body wanted at most, decompressed; omitted = headers only, the body is dropped */
  maximo?: number;
};
export type Respuesta = { ok: true; estado: number; cabecera(nombre: string): string | null; cuerpo: Buffer }
  | { ok: false; por: "salto" | "red"; motivo: string }; // salto: a redirect `valida` refused; red: anything else, a non-public address included
export type Pedir = (url: string, o: OpcionesPedir) => Promise<Respuesta>;

const NO_PUBLICA = "no es una dirección pública de internet: el servidor no la pide";

/** `resolver` and `conectar` are seams for tests (a DNS and a wire that never leave the machine). */
export function crearPedir(c: { loopback?: boolean; resolver?: Resolver; conectar?: RequestOptions["createConnection"] } = {}): Pedir {
  const resolver = c.resolver ?? (dnsLookup as unknown as Resolver);
  const vale = (ip: string) => esPublica(ip) || c.loopback === true && esLoopback(ip);
  const lookup = ((host: string, o: { all?: boolean; family?: number; hints?: number }, cb: (e: Error | null, d: string | LookupAddress[], f?: number) => void) => {
    resolver(host, { all: true, family: o.family, hints: o.hints }, (e, dirs) => {
      if (e) return cb(e, []);
      const buenas = dirs.filter((d) => vale(d.address)); // a site with one public and one private address is asked at the public one
      if (!buenas.length) return cb(new Error(`${host} ${NO_PUBLICA}`), []);
      return o.all ? cb(null, buenas) : cb(null, buenas[0].address, buenas[0].family);
    });
  }) as unknown as LookupFunction;

  const abrir = (u: URL, accept: string, signal: AbortSignal) => new Promise<IncomingMessage>((ok, mal) => {
    if (u.protocol !== "https:" && u.protocol !== "http:") return mal(new Error("solo http o https"));
    if (u.username || u.password) return mal(new Error("sin usuario ni contraseña dentro"));
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) && !vale(host)) return mal(new Error(`${host} ${NO_PUBLICA}`)); // an address written as numbers never reaches lookup
    // the same headers Node's fetch sent, so a site answers what it always answered
    const headers = { accept, "accept-language": "*", "sec-fetch-mode": "cors", "user-agent": "node", "accept-encoding": "br, gzip, deflate" };
    const req = (u.protocol === "https:" ? pedirHttps : pedirHttp)(u, { method: "GET", headers, signal, lookup, ...(c.conectar ? { createConnection: c.conectar } : { agent: false }) }, ok);
    req.on("error", mal);
    req.end();
  });

  return async (url, o) => {
    let signal = AbortSignal.timeout(o.ms), res: IncomingMessage | null = null;
    try {
      let u = new URL(url);
      for (let i = 0; i <= o.saltos; i++) {
        if (i && !o.total) signal = AbortSignal.timeout(o.ms);
        res = await abrir(u, o.accept, signal);
        res.on("error", () => {}); // a cut after we stop reading is nobody's problem
        const estado = res.statusCode ?? 0, loc = res.headers.location;
        if (estado >= 300 && estado < 400 && loc) {
          res.destroy();
          u = new URL(loc, u);
          const motivo = o.valida(u.toString());
          if (motivo) return { ok: false, por: "salto", motivo: `redirige a ${u.host}: ${motivo}` };
          continue;
        }
        const h = res.headers, cabecera = (n: string) => { const v = h[n]; return v === undefined ? null : Array.isArray(v) ? v.join(", ") : v; };
        return { ok: true, estado, cabecera, cuerpo: o.maximo === undefined ? Buffer.alloc(0) : await leer(res, o.maximo) };
      }
      return { ok: false, por: "red", motivo: `más de ${o.saltos} redirecciones` };
    } catch (e) {
      const x = e as Error & { code?: string };
      return { ok: false, por: "red", motivo: signal.aborted ? `tarda más de ${o.ms / 1000} s` : x.message || x.code || "no contesta" };
    } finally { res?.destroy(); }
  };
}

async function leer(res: IncomingMessage, maximo: number): Promise<Buffer> {
  const largo = Number(res.headers["content-length"]);
  if (Number.isFinite(largo) && largo > maximo) throw new Error(`pesa ${largo} bytes (tope ${maximo})`);
  const cod = String(res.headers["content-encoding"] ?? "").trim().toLowerCase();
  const abre = cod === "br" ? createBrotliDecompress() : cod === "gzip" || cod === "x-gzip" ? createGunzip() : cod === "deflate" ? createInflate() : null;
  const flujo: Readable = abre ? pipeline(res, abre, () => {}) : res;
  const trozos: Buffer[] = []; let n = 0;
  for await (const t of flujo as AsyncIterable<Buffer>) {
    n += t.byteLength;
    if (n > maximo) throw new Error(`pesa más de ${maximo} bytes`);
    trozos.push(t);
  }
  return Buffer.concat(trozos);
}

/** The one a server uses unless told otherwise: public addresses only. */
export const pedirFuera: Pedir = crearPedir();
