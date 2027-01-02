// enlace-apps (A10-M1): the seam between the world's cable (features/disparadores/server.ts) and the scripts of the apps, which the server
// runs (packages/server/src/apps-ejecutar.ts). A package cannot import features/, so the piece hangs this object on itself (`apps`) and the
// server finds it in the list of parts it was given, as enlace-ficha.ts does.
// The two lists below are the REVIEWED part of the cable's catalogue (disparadores TIPOS and ACCIONES; features/disparadores does not compile
// if a name here is not in them). A new receiver of the cable is NOT open to scripts until somebody adds it here on purpose.
import type { ServerPart } from "./index.ts";

/** What a script may hear: a trigger of the cable that fired, by its type. */
export const SUCESOS_APP = ["boton", "zona", "senal"] as const;
export type SucesoApp = (typeof SUCESOS_APP)[number];
/** What a script may do: the receivers that act on the WORLD. The ones that act on a person (teletransporta, da_paso, abre_enlace,
 * vuelve_a_seguro, da_aspecto) stay with whoever builds, in the trigger that person sets off. */
export const VERBOS_APP = ["muestra", "oculta", "mueve", "suena", "explota"] as const;
export type VerboApp = (typeof VERBOS_APP)[number];
/** Longest chain «script → signal → script → …»; the next one is dropped and told. */
export const SALTOS_APP_MAX = 4;

const corto = (v: unknown) => String(v).slice(0, 32);
export const motivoSuceso = (s: unknown): string => `«${corto(s)}» no es un suceso que un script pueda oír; usa uno de: ${SUCESOS_APP.join(", ")} (el tipo del disparador en disparadores.json)`;
export const motivoVerbo = (v: unknown): string => `«${corto(v)}» no está en la lista revisada de lo que un script puede hacer; usa uno de: ${VERBOS_APP.join(", ")}. Lo que actúa sobre una persona lo pone quien construye, en los «receptores» del disparador que esa persona acciona`;

/** The name under which the cable hears an event of an app. The dot keeps it apart from every lock's and mover's signal, and from other apps'. */
export const senalDeApp = (app: string, evento: string): string => `${app}.${evento}`;
export const SENAL_APP_RE = /^(?=.{3,32}$)[a-z0-9][a-z0-9-]*\.[a-z][a-zA-Z0-9]*$/;

/** One firing of the cable, as a script may know it. */
export type DisparoApp = { suceso: SucesoApp; disparador: string; nombre: string };
/** Who caused it: the visible name and an alias that dies with their connection. Never the entity, the id or the account. */
export type QuienApp = { quien: string; alias: string };
export type EnlaceApps = {
  /** The server hands the listener once, only when the world has scripts. `quien` is asked only if an app hears this firing. */
  conectar(alDisparar: (d: DisparoApp, quien: () => QuienApp, salto: number) => void): void;
  /** An app's event reaches the cable: fires the «senal» triggers that hear it. null = done, else why not. */
  senal(app: string, evento: string, salto: number): string | null;
  /** A receiver of the cable, asked by a script. null = done, else why not. */
  hacer(verbo: string, datos: unknown, salto: number): string | null;
};
export type ParteConApps = ServerPart & { apps: EnlaceApps };
export const conApps = (p: ServerPart): p is ParteConApps => p.feature.id === "disparadores" && typeof (p as Partial<ParteConApps>).apps?.conectar === "function";
