// Local output controls. Never send a world intent or repurpose the source clock.
import type { ControlVideo } from "../../packages/render/src/medios.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { ajuste, boton, deslizador, nota, selector } from "./piezas.ts";

export function personalScreen(current: () => ControlVideo | null) {
  const section = document.createElement("section");
  const projection = selector([{ id: "0", texto: "" }, { id: "180", texto: "180°" }, { id: "360", texto: "360°" }], "0", value => change(c => {
    const degrees = Number(value);
    if (degrees === 0 || degrees === 180 || degrees === 360) c.setPanorama?.(degrees);
  }));
  projection.id = "pantalla-personal";
  const view = ajuste({ nombre: "", control: projection }), label = view.children[0]!;
  const hint = nota(""); hint.id = "pantalla-personal-nota";
  projection.setAttribute("aria-describedby", hint.id);
  const normal = projection.children[0]!;
  const range = deslizador({ min: 0, max: 100, paso: 1, valor: 100, texto: v => `${v} %`,
    alCambiar: () => change(c => { if (!volume.hidden) c.fijarVolumen(volume.valueAsNumber / 100); }) });
  const volume = range.children[0] as HTMLInputElement;
  volume.id = "pantalla-volumen";
  const sound = ajuste({ nombre: "", control: range }), level = sound.children[0]!, mute = boton("");
  const audio = document.createElement("section");
  audio.append(sound, mute);
  section.append(view, hint, audio);
  let shown: ControlVideo | null = null, language = "";
  function paint(viewer?: HTMLElement) {
    const host = viewer ?? section;
    if (audio.parentElement !== host) host.append(audio);
    const control = shown = current();
    audio.hidden = section.hidden = !control;
    if (!control) return;
    const degrees = control.panorama?.();
    const available = control.audioAvailable?.() ?? true;
    const canProject = degrees != null && !!control.setPanorama;
    view.hidden = !canProject;
    hint.hidden = !canProject || degrees === 0;
    if (language !== idiomaActivo()) {
      language = idiomaActivo();
      label.textContent = tx("View", "Vista");
      normal.textContent = tx("World", "Mundo");
      hint.textContent = tx("For panoramic video only (180° square, 360° wide 2:1). Stand half a screen width in front of the centre.", "Solo para vídeo panorámico (180° cuadrado, 360° en formato 2:1). Sitúate frente al centro, a una distancia de la mitad del ancho de la pantalla.");
    }
    if (canProject && projection.value !== String(degrees)) projection.value = String(degrees);
    mute.hidden = range.hidden = volume.hidden = !available;
    const action = viewer ? tx("Mute", "Silenciar") : tx("Mute this output", "Silenciar esta salida");
    if (mute.textContent !== action) mute.textContent = action;
    const caption = !available ? tx("No audio on this output", "Esta salida no tiene audio")
      : viewer ? tx("Volume", "Volumen") : tx("My volume", "Mi volumen");
    if (level.textContent !== caption) level.textContent = caption;
    if (available) {
      const value = Math.round(control.volumen() * 100);
      if (volume.valueAsNumber !== value) volume.valueAsNumber = value;
      if (range.children[1]!.textContent !== `${value} %`) range.children[1]!.textContent = `${value} %`;
      volume.setAttribute("aria-valuetext", `${value} %`);
      mute.setAttribute("aria-pressed", String(control.silenciado()));
    }
  }
  function change(apply: (control: ControlVideo) => void) {
    // A replacement may have loaded between the last repaint and the input event.
    if (shown && current() === shown) apply(shown);
    paint(audio.parentElement === section ? undefined : audio.parentElement ?? undefined);
  }
  mute.addEventListener("click", () => change(c => { if (!mute.hidden) c.alternarSilencio(); }));
  return { section, paint };
}
