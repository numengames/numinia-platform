// e2e-auxiliar: a module of other legs, not a leg (tools/piernas.mjs).
// e2e-elegir: shared helper of the e2e legs that boot the QA Range template. That template turns «Choose your avatar» (ELE1) on, and
// the chooser holds the keys of a fresh page, so a leg that is not about it would fail. This seeds, for the pages of a context (or one
// page) and BEFORE the page scripts run, the single thing the page remembers once somebody has chosen (see apps/plaza/elegir-avatar-clave.ts).
// Leg-only: nothing in the product reads a URL or a switch to skip the rule of a world.
const PREFIJO = "numinia.avatar-entrada."; // keep equal to PREFIJO in apps/plaza/elegir-avatar-clave.ts

/** `destino` = a Playwright BrowserContext or Page. Call it before the first `goto`. */
export async function saltarElegirAvatar(destino) {
  await destino.addInitScript((prefijo) => {
    const leer = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) { const v = leer.call(this, k); return v === null && typeof k === "string" && k.startsWith(prefijo) ? "" : v; };
  }, PREFIJO);
}
