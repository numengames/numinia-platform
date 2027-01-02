// The preview reads the server's published positions. It never predicts a firing.
import type { HiloCable } from "../../packages/feature/src/index.ts";
import { CUBO_ALTO_M } from "./client.ts";
export type Punto = HiloCable["origen"];
type Receptor = Record<string, unknown>;
type Cable = Punto & { id: string; tipo: "boton" | "zona" | "senal"; receptores: Receptor[]; alSalir?: Receptor[]; enEspera?: boolean; agotado?: boolean; activa?: boolean };
export type EstiloHilo = HiloCable["estilo"];
export type EstiloDe = (d: Cable, r: Receptor, numero: number) => EstiloHilo;
export type Localizar = (objeto: string, accion: string) => Punto | null;
export const neutro: EstiloDe = (_d, _r, numero) => ({ color: "#d6dbde", apagado: false, visible: true, numero });

/** The quadratic control rises above the higher end. Distance is horizontal. */
export function control(a: Punto, b: Punto): Punto {
  const d = Math.hypot(a.x - b.x, a.z - b.z);
  return { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + (Math.min(3, d / 4) + 0.4), z: (a.z + b.z) / 2 };
}

/** 25 segments put a vertex exactly at 88%, where the arrow points. */
export function curva(a: Punto, b: Punto): Punto[] {
  const m = control(a, b);
  return Array.from({ length: 26 }, (_, i) => {
    const t = i / 25, u = 1 - t;
    return { x: a.x * u + b.x * t, y: a.y * u * u + 2 * m.y * t * u + b.y * t * t, z: a.z * u + b.z * t };
  });
}

function destino(r: Receptor, localizar: Localizar): Punto | null {
  // An explosion that names a thing also carries placeholder coordinates: never point at those.
  if (r.objeto) return localizar(String(r.objeto), String(r.accion));
  if (!Number.isFinite(r.x) || !Number.isFinite(r.z)) return null;
  return { x: Number(r.x), y: Number(r.y ?? 0), z: Number(r.z) };
}
const igual = (p: Punto | undefined, q: Punto) => p?.x === q.x && p.y === q.y && p.z === q.z;

/** One cache per open builder. Reuse paths across selection, style and unrelated state changes. */
export function crearPlano() {
  let anteriores = new Map<string, HiloCable>();
  let ultima: HiloCable[] = [];
  function lista(ds: readonly Cable[], construir: boolean, elegido: string, localizar: Localizar = () => null, estilo: EstiloDe = neutro): HiloCable[] {
    const nuevos = new Map<string, HiloCable>();
    if (construir) for (const d of ds) {
      const alto = d.tipo === "boton" ? CUBO_ALTO_M - (d.enEspera || d.agotado || d.activa === false ? 0.06 : 0) : d.tipo === "zona" ? 0.5 : 0;
      const origen = { x: d.x, y: d.y + alto, z: d.z }, activo = d.id === elegido;
      const acciones = d.receptores.concat(d.alSalir ?? []);
      acciones.forEach((r, i) => {
        const e = estilo(d, r, i + 1);
        if (!e.visible) return;
        const clave = `${d.id}:${i}`, previo = anteriores.get(clave), fin = destino(r, localizar);
        const mismos = previo && igual(previo.origen, origen) && (fin ? igual(previo.curva.at(-1), fin) : !previo.curva.length);
        if (mismos && previo.elegido === activo && previo.estilo.color === e.color && previo.estilo.apagado === e.apagado &&
            previo.estilo.numero === e.numero && previo.estilo.icono === e.icono && previo.estilo.verbo === e.verbo) {
          nuevos.set(clave, previo); return;
        }
        const puntos = mismos ? previo.curva : fin ? curva(origen, fin) : [];
        nuevos.set(clave, { id: d.id, origen, curva: puntos, elegido: activo, opacidad: activo ? 1 : 0.3, estilo: e });
      });
    }
    anteriores = nuevos;
    const resultado = [...nuevos.values()];
    if (resultado.length !== ultima.length || resultado.some((h, i) => h !== ultima[i])) ultima = resultado;
    return ultima;
  }
  return { lista };
}
