// The frame meter's façade: medidor-ui.ts (and its ring and census, medidor-vivo.ts) lands right after the first frame. The
// API is whole from the first line; until the module lands there are no frames to count and nothing is drawn.
import { alPrimerCuadro } from "./primer-cuadro.ts";

type Real = ReturnType<typeof import("./medidor-ui.ts").montarMedidor>;

export function montarMedidorPuerta(o: { activo: boolean; view: { censo(): unknown } }): Real {
  let real: Real | null = null, activo = o.activo;
  alPrimerCuadro(() => import("./medidor-ui.ts").then((m) => { real = m.montarMedidor({ activo, view: o.view }); }));
  return {
    get vivo() { return real!.vivo; },
    get activo(): boolean { return real ? real.activo : activo; },
    encender: (si) => { activo = si; real?.encender(si); },
    cuadro: (m) => real?.cuadro(m),
    pintar: (ahora, estado) => real?.pintar(ahora, estado),
    lineaVR: () => real?.lineaVR() ?? [],
    resumen: () => real?.resumen() ?? ({ cuadros: 0 } as ReturnType<Real["resumen"]>),
    censo: () => o.view.censo(),
    reiniciar: () => real?.reiniciar(),
  };
}
