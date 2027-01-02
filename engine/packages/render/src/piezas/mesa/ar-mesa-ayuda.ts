// AR4: table help. Says what a capsule is and where it goes: on pointing («Pesca»), and once more on grabbing («Pesca. Lánzala al suelo»).
// The panel is a text plane in 3D space (drawn only when a document exists, so the logic runs without a DOM); the integrator
// places `root` and provides voice and screen reader through `anunciar`. Announces only on change, never per frame.
import * as THREE from "three/webgpu";
import { PANEL, fondoGafas } from "../../vr-pintura.ts";

export type TipoMesa = "estanque" | "diana" | "canasta" | "mundo";

const NOMBRE = { estanque: ["Pesca", "Fishing"], diana: ["Dardos", "Darts"], canasta: ["Canasta", "Hoops"], mundo: ["Mundo", "World"] } as const;
const DESTINO = { estanque: ["Lánzala al suelo", "Throw it at the floor"], diana: ["Lánzala a la pared", "Throw it at the wall"], canasta: ["Lánzala a la pared", "Throw it at the wall"], mundo: ["Lánzala a una mesa o al suelo", "Throw it at a table or the floor"] } as const;

/** The sentence for a focus: name; once held, name and destination. Empty when nothing is in focus. */
export function fraseMesa(tipo: TipoMesa | null, cogida: boolean, ingles: boolean): string {
  if (!tipo) return "";
  const i = ingles ? 1 : 0;
  return cogida ? `${NOMBRE[tipo][i]}. ${DESTINO[tipo][i]}` : NOMBRE[tipo][i];
}

const ANCHO = 0.4, ALTO = 0.1; // metres of the panel

export function crearAyudaMesa(ingles: boolean, anunciar: (s: string) => void) {
  const root = new THREE.Group();
  root.name = "ar-mesa-ayuda";
  let lienzo: HTMLCanvasElement | null = null;
  let textura: THREE.CanvasTexture | null = null;
  let malla: THREE.Mesh | null = null;
  if (typeof document !== "undefined") {
    lienzo = document.createElement("canvas");
    lienzo.width = 512; lienzo.height = 128;
    textura = new THREE.CanvasTexture(lienzo); textura.colorSpace = THREE.SRGBColorSpace;
    malla = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO, ALTO), new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false }));
    malla.visible = false;
    root.add(malla);
  }
  let ultimo = ""; // last text shown/announced
  let vivo = true;
  const pintar = (texto: string) => {
    if (!malla || !lienzo || !textura) return;
    malla.visible = texto !== "";
    const c = lienzo.getContext("2d");
    if (!c || !texto) return;
    fondoGafas(c, lienzo.width, lienzo.height);
    c.fillStyle = PANEL.texto; c.font = "bold 40px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(texto, lienzo.width / 2, lienzo.height / 2, lienzo.width - 24);
    textura.needsUpdate = true;
  };
  const decir = (texto: string) => {
    if (!vivo || texto === ultimo) return;
    ultimo = texto;
    pintar(texto);
    if (texto) anunciar(texto);
  };
  return {
    root,
    /** Focus changed (or grabbed). Same focus and same grab state is silent. */
    foco(tipo: TipoMesa | null, cogida: boolean): void { decir(fraseMesa(tipo, cogida, ingles)); },
    /** Free text (e.g. «no data»). Same text twice in a row is silent. */
    mensaje(texto: string): void { decir(texto); },
    fin(): void {
      if (!vivo) return;
      vivo = false;
      if (malla) { root.remove(malla); malla.geometry.dispose(); (malla.material as THREE.Material).dispose(); }
      textura?.dispose();
      malla = null; textura = null; lienzo = null;
    },
  };
}
