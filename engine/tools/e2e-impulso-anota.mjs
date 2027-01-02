// e2e-auxiliar: a module of other legs, not a leg (tools/piernas.mjs).
// What the dash leg (tools/e2e-piernas/impulso.mjs) writes down INSIDE the page, at the moment each thing happens. Reading it later over the debug
// connection is not the same on a machine short of CPU (measured: 4 red runs of 6 with one busy core): by the time the leg pressed «during the
// wait» the 2 s wait was over, so the press was a normal dash; and `features.log` keeps the last 32 events only, so in a busy plaza the sound of the
// first dash is gone before it is counted. Self-contained: Playwright sends its source to the page (test/impulso-anota.test.ts runs it in Node).
export function anotar() {
  const n = globalThis.__numinia, s = n.session, log = s.features.log;
  const a = globalThis.__anota = { sonidos: 0, enfriaAlPulsar: [], chipEnEspera: false };
  const meter = log.push;
  log.push = function (...e) {
    for (const x of e) if (x.feature === "sonido" && x.event === "suena" && x.msg.sonido === "impulso") a.sonidos++;
    return meter.apply(this, e);
  };
  // capture phase: the wait left (applied inputs, the simulation's own count) before the page handles the key
  globalThis.addEventListener("keydown", (e) => { if (e.code === "KeyT") a.enfriaAlPulsar.push(s.predicho().imp); }, true);
  const v = n.view, dibuja = v.sync.bind(v);
  v.sync = (yo, otros) => {
    if (!a.chipEnEspera && s.predicho().imp > 0) a.chipEnEspera = [...document.querySelectorAll("#acciones button")].some((b) => b.classList.contains("enfriando"));
    return dibuja(yo, otros);
  };
}
