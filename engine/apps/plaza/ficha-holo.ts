// Static vector landscape behind the full resolution portrait. The silhouette stays until the image has loaded.
export const HUECOS_HOLO = [
  { id: "arma", forma: "arma", idx: 0, lado: "i" },
  { id: "reliquia-1", forma: "reliquia", idx: 0, lado: "i" },
  { id: "reliquia-2", forma: "reliquia", idx: 1, lado: "d" },
  { id: "reliquia-3", forma: "reliquia", idx: 2, lado: "d" },
] as const;
export type HuecoHolo = (typeof HUECOS_HOLO)[number];

// Only constants, never a name or other world data.
const paisaje = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 304 160" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true">
  <path fill="var(--n-elev)" d="M0 0h304v101L206 24H98L0 101z"/>
  <path fill="none" stroke="var(--n-linea)" d="M0 24h304M0 36h304M0 61h304M0 106h304M0 154h304M98 24L0 101M206 24l98 77M0 5h51v19M68 24V11h36v13M75 11V0m24 11V0M200 24V11h36v13M206 11V0m24 11V0M264 5h40"/>
  <ellipse cx="255" cy="59" rx="27" ry="4" fill="var(--n-linea)"/>
  <path fill="var(--n-texto3)" d="M242 0h20l9 39h-11v18h-5l-3-18-3 18h-5V39h-11z"/>
  <ellipse cx="152" cy="149" rx="46" ry="7" fill="var(--n-linea)"/>
  <g class="fi-fig-cuerpo" fill="currentColor"><circle cx="152" cy="22" r="15"/><path d="M130 45q22-13 44 0l8 46-8 1-8-32v34l5 54h-12l-7-48-7 48h-12l5-54V60l-8 32-8-1z"/><path stroke="var(--n-sup)" stroke-width="2" d="M143 20h5m8 0h5m-12 7h6"/></g>
</svg>`;

let plantilla: Element | undefined;
export function dibujoHolo(): Node {
  plantilla ??= new DOMParser().parseFromString(paisaje, "image/svg+xml").documentElement;
  return document.importNode(plantilla, true);
}
