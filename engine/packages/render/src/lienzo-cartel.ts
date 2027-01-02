// Painted signs: a canvas with its sRGB texture, and optionally the flat plane that shows it.
import * as THREE from "three/webgpu";

/** A canvas of `ancho` × `alto` px and the sRGB texture that reads it. */
export function crearLienzo(ancho: number, alto: number): { lienzo: HTMLCanvasElement; textura: THREE.CanvasTexture } {
  const lienzo = document.createElement("canvas"); lienzo.width = ancho; lienzo.height = alto;
  const textura = new THREE.CanvasTexture(lienzo); textura.colorSpace = THREE.SRGBColorSpace;
  return { lienzo, textura };
}

/** An unlit sign of `ancho` × `alto` metres drawn on a canvas of `px` × `py`; `material` adds to the basic material. */
export function crearCartel(px: number, py: number, ancho: number, alto: number, material: THREE.MeshBasicMaterialParameters = {}) {
  const { lienzo, textura } = crearLienzo(px, py);
  const mat = new THREE.MeshBasicMaterial({ map: textura, ...material });
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), mat);
  return {
    lienzo, textura, material: mat, malla,
    /** Draw on the canvas (`dibujar` clears what it needs to) and send the new picture to the screen. */
    repintar(dibujar: (g: CanvasRenderingContext2D) => void): void { dibujar(lienzo.getContext("2d")!); textura.needsUpdate = true; },
    /** Releases the texture, the material and the geometry; taking the mesh out of the scene is the caller's job. */
    soltar(): void { textura.dispose(); mat.dispose(); malla.geometry.dispose(); },
  };
}
