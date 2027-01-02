// What the instance keeps per connection: shared by the loop and by the parts it is split into. Types only.
import type { Transport, Viewer } from "../../net/src/index.ts";
import type { Who } from "./identidad.ts";

/** One input waiting its tick. */
export type Entrada = { seq: number; mx: number; mz: number; buttons: number };
export type Conn = {
  entity: number; transport: Transport; viewer: Viewer;
  queue: Entrada[]; ack: number; dropped: number; bad: number;
  fichas: number; fichasMs: number; // A03-M8: what is left of its frame budget, and when it was last refilled
  inundada?: boolean;               // A03-M8: over budget: nothing else it sends is read
  atraso?: number;                 // ticks in a row with two or more inputs left waiting
  saltados: number;                // BP1: snapshots skipped for this connection because its socket did not drain
  cortada?: boolean;               // BP1: the host was already asked to cut it (once; its close takes a moment)
  atasco?: number;                 // BP1: the clock (ms) when its send buffer first went over the cap and stayed there; unset = it drains
  latido?: { visto: number; oculta: boolean }; // t_9cb3f636: set when the page sends its first heartbeat (an AI, a bot or an older page never does: it is never called gone for silence)
  actividad?: number; // H1: the clock (ms) of the last REAL activity of this person (a step, a jump, or a heartbeat that says the page saw a gesture); set on arrival
  who?: Who; // I1: set once the page shows (or asks for) its guest token
  reanuda?: boolean; // U1R: the page said this connection is the same person coming back after a drop
  invitado?: string; // H3b: the guest id behind a numinia.com person (the page's guest token still names it: uploads)
  nacida?: string; // A05-M4: the guest id made for this connection (it showed no valid token)
  pase?: string; // H3b: the world pass the page sent (PASE), held until its IDENTITY arrives, then handed to identificar and forgotten
  visible?: number[]; // J3: who its last snapshot carried (features ask with api.visible: names over heads)
  voz?: { desde: number; n: number }; // U10: voice frames this second (rate cap)
  vozIA?: { ia: number; n: number; mal: boolean }; // consola-ia: the clip for an AI going through now (only a byte counter: the audio is never kept)
  /** dardos enlazados (net/enlace.ts): a «visita de enlace» — takes part in these features only, has no visible avatar, never moves, gets no snapshots/voice. */
  enlace?: readonly string[];
  vozUltima?: number; // M17: tick of its last accepted voice frame ("speaking now" = within the last 20 ticks)
  vozOidas?: { tick: number; considerados: Set<number>; elegidas: Set<number> }; // M17: which speakers this listener hears, recomputed at most every 10 ticks
  leeSub?: true; // subtitulos: this person reads captions of the voices they hear (a flag the feature sets; never stored)
  vozLeen?: Map<number, number>; // subtitulos: listeners with captions on that were sent this speaker's voice -> tick of the last frame
  anfitrion?: string; // ADR-080: the host this connection asked for (an outside agent signs the world's name)
  leyendo?: true; // condiciones/c5: the others have been told this person is reading the norms (set once identified and still behind the gate; cleared on accepting or leaving)
  admitido?: true; // condiciones/c2: the gate let this connection through (it accepted, or it is an AI); a connection never goes back
  dentro?: true;   // funciones/f1: it was already inside when the world's gate was switched on: let through without accepting; the gate's answers about it say «open"
  acepta?: { desde: number; n: number }; // condiciones/c2: ACEPTAR messages this second (rate cap)
};
