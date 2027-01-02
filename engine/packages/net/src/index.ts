// net: wire format (bit-packed, quantized by schema), area of interest, transports.
// Every message starts with one type byte. The format is additive: new types, never changed ones.

// 6-8 (J7, additive): only a server that runs game features sends them; with no features the wire is unchanged.
// 9 (T1, additive): REPORT, page -> server: how this player entered and how it is going (JSON, see server/sesiones.ts).
// 10 (I1, additive): IDENTITY. page -> server: the guest token it kept (or nothing); server -> page: {token, id, nombre}.
// 11 (U10, additive): VOICE, a frame of a person's microphone; the server relays it only to who is near (voz.ts).
// 12 (H3b, additive): PASE, numinia.com's world pass (a compact JWS), page -> server, before IDENTITY. Own cap PASE_MAX (2048).
// 13-14 (condiciones/c2, additive): CONDICIONES (server -> page: the world's conditions of entry and where you stand; page -> server,
// one byte: "send them again") and ACEPTAR (page -> server: what you accept). See mensajes.ts.
// 15 (condiciones/c5, additive): LEYENDO, server -> page: who is still reading the norms (the others draw them inside a bubble). Only a world with the gate on sends it.
// 17 (M18 trozo 3, additive): PANTALLA, a screen shared onto the world's video screen: encoded frames, relayed to who is within reach of that screen (pantalla.ts).
// 18 (consola-ia story 3, additive): VOZ_IA, a person's voice clip for the one AI whose bubble they stand in: relayed to that AI alone, never kept; the AI's line back goes to the sender alone (voz-ia.ts).
// 19 (consola-ia story 5, additive): CORTAR_IA, a person cuts the AI whose bubble they stand in (stop speaking now): relayed to that AI alone, 4 bytes, never kept (cortar-ia.ts).
// 20 (H1 sleeping worlds, additive): INACTIVO, server -> one page: «your session closes in N seconds unless you act» / «cancelled»; 3 bytes (inactividad.ts). LATIDO may carry a third byte: «the page saw real activity».
export const MSG = { INPUT: 1, SNAPSHOT: 2, PING: 3, PONG: 4, WELCOME: 5, CATALOG: 6, FEATURE: 7, STATE: 8, REPORT: 9, IDENTITY: 10, VOICE: 11, PASE: 12, CONDICIONES: 13, ACEPTAR: 14, LEYENDO: 15, LATIDO: 16, PANTALLA: 17, VOZ_IA: 18, CORTAR_IA: 19, INACTIVO: 20 } as const;
export * from "./bits.ts"; // bit packing and the schema codec
export * from "./instantanea.ts"; // area of interest and SNAPSHOT
export * from "./mensajes.ts"; // the other core messages
export * from "./transporte.ts"; // Transport, close codes, heartbeat, reconnection
export * from "./voz.ts";
export * from "./voz-ia.ts"; // consola-ia story 3: a voice clip for one AI, and its answer to the sender
export * from "./cortar-ia.ts"; // consola-ia story 5: «cut» — stop the AI whose bubble you are in from speaking
export * from "./inactividad.ts"; // H1: the notice before an idle person's session closes, and the close code
export * from "./pantalla.ts"; // M18 trozo 3: a shared screen on the world's video screen, relayed like the voice
export * from "./enlace.ts"; // dardos enlazados (E1): the «visita de enlace»

/** Wire format version, sent at the end of WELCOME. 1 = everything before J2 (it was never written on the wire);
 * 2 = J2: SNAPSHOT carries height (own vertical state exact, others with height in their own list), INPUT has a
 * buttons byte; 3 = sim 5: the own part of SNAPSHOT grows by 10 bytes (horizontal velocity and the movement counters, see
 * instantanea.ts). A page whose number differs from its server's must reload. */
export const WIRE_FORMAT = 4;

// ---------- frame caps: the largest message the wire takes, by type (limits.json names them here) ----------
export const REPORT_MAX = 1000; // the server's WebSocket refuses frames over WS_FRAME_MAX (1024) bytes, PASE aside
/** Characters an identity request carries: a guest token or a1 ticket (≤ 120) or an outside agent's a2 ticket (ADR-080). */
export const IDENTIDAD_MAX = 200;
/** Largest PASE frame (type byte included) and, with it, the server's WebSocket maxPayload: the biggest frame any message may have. */
export const PASE_MAX = 2048;
/** Largest frame of every other message type: the server's WebSocket used to refuse anything over it (and still does, except PASE). */
export const WS_FRAME_MAX = 1024;
