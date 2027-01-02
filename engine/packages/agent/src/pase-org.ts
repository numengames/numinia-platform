// pase-org (ia-organizacion): how an organization's AI asks numinia.com for its world pass. The AI belongs to an organization
// of numinia.com, not to a world: every ~8 minutes the bridge signs a short request with the agent's own key and numinia.com
// answers a pass (10 min, Ed25519 JWS, pase.ts) for the world named in `aud`, or says why not («apagada» = switched off).
//   POST {NUMINIA_URL}/api/agents/pass   body {org, agent, aud, t, sig}   -> {pass, exp} | {error, texto}
//   sig = Ed25519 over the ASCII bytes `numinia-agent-pass:<org>:<agent>:<aud>:<t>`   (t = seconds; numinia.com accepts ± 60 s)
// TOKEN WAY (corte 2): instead of signing, the bridge sends the agent's access token (`ntk_` + 43 base64url, shown once by the panel):
//   POST {NUMINIA_URL}/api/agents/pass   Authorization: Bearer <token>   body {org, agent, aud}   -> {pass, exp} | {error, texto}
//   Same answers as the key way; a 401 there means «token wrong or renewed» and is FINAL (motivo "token"). The token is never
//   written anywhere (not in logs, errors or texts from numinia.com: an echoed copy is scrubbed).
// WHICH WORLD (`mundoDe`): the pass opens the world named in `aud`, so that id never comes from the world's own word. It is the one in the
// settings (AGENTE_MUNDO), or the one numinia.com serves at the address the bridge connects to:
//   token way:  GET {NUMINIA_URL}/api/agents/me?org=…&agent=…  (Bearer) -> { enabled, worlds: [{ id, ws }] }
//   both ways:  GET {NUMINIA_URL}/api/mundos/<id>  -> { worldId, url }: where the world that this one SAYS it is is really served
//               (public; a private world is a 404 here, so with a key it needs AGENTE_MUNDO).
// The fetcher is injected (`PedirPase`) so the bridge is tested without a network; `pedirPaseHttp` is the real one.
// NO `node:` HERE (M1): the key way's signature is injected (`pedirPaseFirmado({ firmar })`); its Node form with a KeyObject,
// `pedirPaseHttp`, lives in pase-org-clave.ts. So the token way bundles for a Cloudflare Worker (scripts/empaquetar-puente.mjs).

import { mundoDeUrl } from "../../instance/src/identidad.ts";
import { textoHasta } from "./leer-mundo.ts";

export const PREFIJO_PASE = "numinia-agent-pass";
const PEDIR_PASE_MS = 8000;            // how long the request may take before the bridge gives up and tries again
export type RespuestaPase =
  | { ok: true; pase: string; exp: number }   // exp: seconds since epoch, as in the pass
  | { ok: false; motivo: "apagada" | "rechazado" | "red" | "token"; texto: string };
/** Asks for a pass to enter the world `aud` (its id in numinia.com). Never throws. */
export type PedirPase = ((aud: string) => Promise<RespuestaPase>) & { mundoDe?: MundoDe };
/** The id of the world numinia.com serves at `host` (null = it does not say). `dice` = the id the world claims: only a hint to check. Never throws. */
type MundoDe = (host: string, dice: string | null) => Promise<{ ok: true; mundo: string | null } | Extract<RespuestaPase, { ok: false }>>;

/** The exact bytes the agent signs (ASCII). */
export const mensajePase = (org: string, agente: string, aud: string, t: number): string => `${PREFIJO_PASE}:${org}:${agente}:${aud}:${t}`;

export const FORMA_TOKEN = /^ntk_[A-Za-z0-9_-]{43}$/;

/** One POST to /api/agents/pass and the mapping of its answer; `secreto` (the token, if any) is scrubbed from every text. */
async function postPase(f: typeof fetch, base: string, headers: Record<string, string>, body: Record<string, unknown>, tokenFinal: boolean, secreto?: string): Promise<RespuestaPase> {
  const limpio = (x: string): string => (secreto ? x.split(secreto).join("«token»") : x);
  let r: Response, j: unknown;
  try {
    r = await f(`${base}/api/agents/pass`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(PEDIR_PASE_MS), redirect: "manual" });
    if (r.type === "opaqueredirect" || (r.status >= 300 && r.status < 400)) return { ok: false, motivo: "red", texto: `la dirección de numinia.com redirige a otra (HTTP ${r.status}): no la sigo, la petición lleva la credencial; pon en NUMINIA_URL la dirección final` };
    j = await r.json().catch(() => null);
  } catch (e) { return { ok: false, motivo: "red", texto: limpio(`no llego a numinia.com (${(e as Error).name === "TimeoutError" ? "tarda demasiado" : (e as Error).message})`) }; }
  const d = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
  if (r.ok && typeof d.pass === "string" && d.pass.length <= 4096 && typeof d.exp === "number" && Number.isFinite(d.exp)) return { ok: true, pase: d.pass, exp: d.exp };
  const texto = limpio(typeof d.texto === "string" ? d.texto.slice(0, 300) : `numinia.com contestó ${r.status}`);
  if (tokenFinal && r.status === 401) return { ok: false, motivo: "token", texto };
  return { ok: false, motivo: d.error === "apagada" ? "apagada" : "rechazado", texto };
}

const MUNDO_ID = /^[A-Za-z0-9][\w.-]{0,63}$/;
/** numinia.com's own answer to «which world is at this address?» (see WHICH WORLD above). */
function mundoSegunNuminia(f: typeof fetch, base: string, yo?: { org: string; agente: string; token: string }): MundoDe {
  const leer = async (ruta: string, headers: Record<string, string> = {}): Promise<{ status: number; d: Record<string, unknown> }> => {
    const r = await f(`${base}${ruta}`, { headers, signal: AbortSignal.timeout(PEDIR_PASE_MS) });
    let j: unknown = null;
    try { j = JSON.parse(await textoHasta(r)); } catch { /* not JSON: it says nothing */ }
    return { status: r.status, d: (j && typeof j === "object" ? j : {}) as Record<string, unknown> };
  };
  return async (host, dice) => {
    const limpio = (x: unknown): string => String(x).split(yo?.token ?? "\0").join("«token»").slice(0, 300);
    try {
      if (yo) {
        const { status, d } = await leer(`/api/agents/me?${new URLSearchParams({ org: yo.org, agent: yo.agente })}`, { authorization: `Bearer ${yo.token}` });
        if (status === 401) return { ok: false, motivo: "token", texto: limpio(d.texto ?? "") };
        if (status === 200 && d.enabled === false) return { ok: false, motivo: "apagada", texto: "" };
        const suyos = (status === 200 && Array.isArray(d.worlds) ? d.worlds as { id?: unknown; ws?: unknown }[] : []).filter((w) => typeof w?.id === "string" && mundoDeUrl(String(w.ws)) === host);
        const w = suyos.find((x) => x.id === dice) ?? suyos[0];
        if (w) return { ok: true, mundo: w.id as string };
      }
      if (dice && MUNDO_ID.test(dice)) {
        const { status, d } = await leer(`/api/mundos/${dice}`);
        if (status === 200 && d.worldId === dice && typeof d.url === "string" && mundoDeUrl(d.url) === host) return { ok: true, mundo: dice };
      }
      return { ok: true, mundo: null };
    } catch (e) { return { ok: false, motivo: "red", texto: limpio(`no llego a numinia.com (${(e as Error).name === "TimeoutError" ? "tarda demasiado" : (e as Error).message})`) }; }
  };
}

/** Signs the ASCII line `mensajePase(…)` with the agent's Ed25519 key; answers the signature in base64url. */
export type FirmarPase = (linea: string) => string | Promise<string>;

/** Key way with the signature injected (the Node form with a KeyObject is pase-org-clave.ts `pedirPaseHttp`). */
export function pedirPaseFirmado(o: {
  numiniaUrl: string; org: string; agente: string; firmar: FirmarPase; ahora?: () => number; fetcher?: typeof fetch;
}): PedirPase {
  const ahora = o.ahora ?? Date.now, f = o.fetcher ?? fetch;
  const base = o.numiniaUrl.replace(/\/+$/, "");
  return Object.assign(async (aud: string) => {
    const t = Math.floor(ahora() / 1000);
    const sig = await o.firmar(mensajePase(o.org, o.agente, aud, t));
    return postPase(f, base, {}, { org: o.org, agent: o.agente, aud, t, sig }, false);
  }, { mundoDe: mundoSegunNuminia(f, base) });
}

/** Token way. Throws (without echoing the token) if the token does not have the right shape: no network call is made. */
export function pedirPaseToken(o: { numiniaUrl: string; org: string; agente: string; token: string; fetcher?: typeof fetch }): PedirPase {
  if (!FORMA_TOKEN.test(o.token)) throw new Error("AGENTE_TOKEN no tiene la forma de un token de acceso (ntk_ y 43 caracteres); cópialo entero del panel «Agentes» de numinia.com");
  const f = o.fetcher ?? fetch, base = o.numiniaUrl.replace(/\/+$/, ""), token = o.token;
  return Object.assign((aud: string) => postPase(f, base, { authorization: `Bearer ${token}` }, { org: o.org, agent: o.agente, aud }, true, token),
    { mundoDe: mundoSegunNuminia(f, base, { org: o.org, agente: o.agente, token }) });
}

/** The `state` inside our own pass (read, not verified: the world verifies it). null when it is not an AI's pass. */
export function estadoDelPase(pase: string): "activa" | "dormida" | null {
  try {
    const b64 = (pase.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/"); // base64url → base64 (atob takes it unpadded)
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))) as { state?: unknown };
    return p.state === "activa" || p.state === "dormida" ? p.state : null;
  } catch { return null; }
}
