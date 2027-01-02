// Part of the lazy builder. No subscriptions to moving things outside build mode.
import { crearPlano, type EstiloDe, type EstiloHilo, type Punto } from "../../features/disparadores/hilos.ts";
import { estiloDe, type ContextoImportancia } from "../../features/disparadores/importancia.ts";
import { contextoDelCable, type FuentesCable } from "../../features/disparadores/cable-contexto.ts";
import { idiomaActivo } from "../../packages/feature/src/idioma.ts";
import { ojoCable } from "./cable-controles.ts";
import type { disparadores } from "../../features/disparadores/client.ts";
import type { movedores } from "../../features/movedores/client.ts";

type Objeto = Record<string, unknown> & { id: string };
export type FuentesHilos = {
  disparadores: Pick<typeof disparadores, "lista" | "verHilos" | "alCambiar">;
  movedores: Pick<typeof movedores, "uno" | "alCambiar">;
  persona(id: string): Punto | null;
  sonidos?(): FuentesCable["sonidos"];
};

/** The viewer supplies visibility; only the published switch can turn a wire off. */
export function estiloHilo(d: Parameters<EstiloDe>[0], r: Record<string, unknown>, numero: number,
  visible = true, contexto: ContextoImportancia = {}, idioma = "es"): EstiloHilo {
  const { color, icono, verbo } = estiloDe(r, contexto, idioma);
  return { color, icono, verbo, numero, visible, apagado: d.activa === false };
}

/** A drawer row is selected by focus (keyboard) or click. Only one selection, including a picked cube. */
export function abrirHilos(f: FuentesHilos, objetos: () => Objeto[], cuerpo: HTMLElement, estilo?: EstiloDe) {
  const plano = crearPlano();
  const ids = new Set<string>();
  let elegido = "", deFila = false, sigueObjetos = false;
  let ds = f.disparadores.lista();
  function refrescar() {
    if (!ds.some(d => d.id === elegido)) elegido = "";
    let cosas: Objeto[] | undefined;
    const destinos = new Map<string, Punto | null>();
    const contexto: ContextoImportancia = {};
    ids.clear(); sigueObjetos = false;
    function localizar(id: string, accion: string) {
      const clave = `${accion}:${id}`;
      if (destinos.has(clave)) return destinos.get(clave)!;
      const p = buscar(id, accion);
      destinos.set(clave, p);
      return p;
    }
    function buscar(id: string, accion: string) {
      if (accion === "mueve") { ids.add(id); return f.movedores.uno(id); }
      sigueObjetos = true;
      cosas ??= objetos();
      const o = cosas.find(x => x.id === id) ?? cosas.find(x => x.nombre === id);
      if (!o) return f.persona(id);
      return { x: Number(o.x), y: Number(o.y), z: Number(o.z) };
    }
    const lista = plano.lista(ds, true, elegido, localizar, estilo ?? ((d, r, numero) => {
      const visible = ojoCable.visible(d.id);
      // A missing destination has no curve, but its badge must still flag the broken link.
      let ctx = contexto;
      if (visible && r.objeto && !localizar(String(r.objeto), String(r.accion))) {
        ctx = r.accion === "mueve" ? { movedores: [] } : { objetos: [] };
      }
      if (r.accion === "suena" && !contexto.sonidos) {
        const { sonidos } = contextoDelCable({ objetos: [], movedores: [], misiones: [], sonidos: f.sonidos?.() });
        if (sonidos.length) contexto.sonidos = sonidos;
      }
      return estiloHilo(d, r, numero, visible, ctx, idiomaActivo());
    }));
    f.disparadores.verHilos(lista);
  }
  function elegir(id: string, fila = false) {
    deFila = fila;
    if (elegido === id) return;
    elegido = id; refrescar();
  }
  function fila(e: Event) {
    const li = (e.target as Element).closest<HTMLElement>("#cable-lista > li");
    if (li) elegir(li.dataset.cable ?? "", true);
  }
  cuerpo.addEventListener("focusin", fila);
  cuerpo.addEventListener("click", fila, true);
  const quitarCable = f.disparadores.alCambiar(() => { ds = f.disparadores.lista(); refrescar(); });
  const quitarMovil = f.movedores.alCambiar(id => { if (ids.has(id)) refrescar(); });
  const quitarOjo = ojoCable.alCambiar(refrescar);
  refrescar();
  return {
    refrescar,
    cambioObjeto() { if (sigueObjetos) refrescar(); },
    cerrarCajon() { if (deFila) elegir(""); },
    tocar(key: string | null) {
      const id = key?.match(/^disparadores:([^:]+)(?::marca)?$/)?.[1];
      elegir(id ?? "");
      return !!id;
    },
    cerrar() {
      quitarCable(); quitarMovil(); quitarOjo();
      cuerpo.removeEventListener("focusin", fila);
      cuerpo.removeEventListener("click", fila, true);
      f.disparadores.verHilos([]);
    },
  };
}
