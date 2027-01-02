// capsulas — the page's first-load part (CAP2): ONLY the action bar's entries. The box itself has no client part (its cards, notices and verbs come from
// the server's catalogue; the chunk apps/plaza/capsulas.ts draws them), but a slot of the bar holds an ACTION a feature registered, so each kind of capsule
// registers one here: «Capsule: pond» on a key of the bar. The declaration is deliberately a stub (same id and version as the server's: the catalogue is
// the server's): the real one weighs several kilobytes of text that a world with the capsules off would pay for. An entry is available only while the
// box offers its kind, so with the piece off the bar shows it as not possible and nothing else changes. A refusal arrives as the server's own notice.
import { clientPart, defineFeature } from "../../packages/feature/src/index.ts";
import type { ClientPart } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { capsulasPagina } from "./pagina.ts";
import { TIPOS, accionDe } from "./tipos.ts";

const LABEL_EN: Record<string, string> = { estanque: "pond", diana: "dartboard", canasta: "hoop" };
const stub = defineFeature({ id: "capsulas", version: 1, level: "base", describe: "Cápsulas: la caja de actividades que se lanzan (la declaración completa es la del servidor)." }); // i18n-ok: the stub's text is never shown (the server's declaration is the catalogue)
const parte: ClientPart = clientPart(stub, (api) => {
  for (const t of TIPOS) api.action({
    id: accionDe(t),
    get label() { return tx(`Capsule: ${LABEL_EN[t] ?? t}`, `Cápsula: ${t}`); },
    get description() { return tx("Throw it from your back", "Lánzala desde la espalda"); },
    disponible: () => capsulasPagina.tipos().includes(t),
    run: () => { capsulasPagina.lanzar(t); },
  });
});
export default parte;
