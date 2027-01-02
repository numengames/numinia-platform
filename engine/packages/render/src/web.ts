// web (N17): web screens in the world. Each screen is a panel (one plane, one canvas texture: its title, its site, a
// short text and a button) that every device draws, plus — on a computer or a phone, near it, outside XR — the real
// page in an iframe laid over the panel with CSS 3D transforms (three.js' CSS3DRenderer, MIT, loaded with the first
// screen: the trick every «web page in 3D» demo uses). The DOM layer sits on top of the canvas, so the page
// is read, scrolled and clicked like any page; what stands between you and it is not drawn over it, so the iframe
// only shows within VER_IFRAME_M, in front of the camera, and when no solid box of the world (U10) stands in the way.
// Inside VR/AR there is no DOM in the headset's picture (WebXR draws only WebGL): the panel is the preview, and its
// button is a ray target («Abrir fuera de VR») that hands the screen to the page (`alAbrirFuera`): the page leaves VR
// and offers the link. A site that refuses to be framed is a card with an «Abrir» link on every device (no iframe).
// The iframe: sandbox without top navigation, no camera/microphone/geolocation/… (allow = 'none'), no referrer (a video player: the origin only).
import { enlaceAbrible } from "../../relieve/src/direccion.ts";
import * as THREE from "three/webgpu";
import type { Panel } from "./manos.ts";
import { conDorso } from "./dorso.ts";
import { ACCION_CSS, ACCION_TINTA_CSS, CONTORNO_CSS, LETRA2_CSS, LETRA_CSS, PAPEL_CSS, PAPEL_SUAVE_CSS } from "./paleta.ts";
import { FUENTE_ESCENA, ajustar } from "./letra-escena.ts";

import { VER_IFRAME_M, QUITAR_IFRAME_M, PX_ANCHO, SANDBOX, PERMISOS, PERMISOS_VIDEO, REFERER_VIDEO, tapadoPorCajas, puntoEnCuadrilatero } from "./web-politica.ts";
import { crearCartel } from "./lienzo-cartel.ts";
export { VER_IFRAME_M, QUITAR_IFRAME_M, PX_ANCHO, SANDBOX, PERMISOS, PERMISOS_VIDEO, REFERER_VIDEO, tapadoPorCajas };

export type PantallaVista = { id: string; url: string; titulo: string; texto: string; x: number; y: number; z: number; ry: number; ancho: number; alto: number; enmarcar: boolean;
  /** Undefined for individual browsing, zero when sharing starts, then one revision per operator navigation. */
  navigation?: number;
  /** A video screen: the address of the player as it should start RIGHT NOW (already some seconds in). The page (composition root) builds it; render knows nothing of features/. */
  reproductor?: () => string;
  /** The key of a video screen of the world: the content is drawn over that monitor (its place, turn and size), not on a panel of its own. */
  en?: string };
/** A video screen as it stands now, in the world's coordinates; `enVivo` = a live share is on it (the share wins). */
export type Monitor = { pos: THREE.Vector3; giro: THREE.Quaternion; ancho: number; alto: number; enVivo: boolean };
export type EstadoPantalla = { id: string; dom: boolean; iframe: boolean; tarjeta: boolean; motivo: string; dist: number };

/** How far in front of its monitor a content is drawn (m). */
const DELANTE_M = 0.01;
/** The bar over the page (title, site, «Abrir en pestaña»), CSS px. */
const BARRA_PX = 60;

type Css = { CSS3DRenderer: new () => { domElement: HTMLElement; setSize(w: number, h: number): void; render(s: THREE.Object3D, c: THREE.Camera): void }; CSS3DObject: new (e: HTMLElement) => THREE.Object3D & { element: HTMLElement } };
type Una = { p: PantallaVista; malla: THREE.Mesh; c: HTMLCanvasElement; tex: THREE.CanvasTexture; firma: string; modoXR: boolean; encima: boolean;
  ancho: number; alto: number; vivo: boolean; rotular?: () => void; el: HTMLDivElement | null; obj: (THREE.Object3D & { element: HTMLElement }) | null; iframe: HTMLIFrameElement | null; panel: Panel; estado: EstadoPantalla };

const host = (url: string) => { try { return new URL(url).host; } catch { return url; } };
const envolver = (g: CanvasRenderingContext2D, t: string, max: number) => {
  const out: string[] = [];
  let l = "";
  for (const w of t.split(/\s+/).filter(Boolean)) { const n = l ? `${l} ${w}` : w; if (g.measureText(n).width > max && l) { out.push(l); l = w; } else l = n; }
  if (l) out.push(l);
  return out;
};

/** `agujero` (H8, hole-punch): when it answers true the page layer is drawn UNDER the canvas and each live screen's panel punches a hole
 * (transparent pixels, depth-tested) in the canvas, so an avatar or any solid thing in front of the screen is drawn over the page instead of
 * vanishing behind it. The render only says yes on a desktop (a canvas with alpha, a mouse to find the hole) and with no post-processing
 * pass (it would drop the canvas' alpha); otherwise the page stays over the canvas as before (the known limit). */
export function crearPantallasWeb(h: { world: THREE.Object3D; camera: THREE.PerspectiveCamera; enXR: () => boolean; cajas: () => ArrayLike<number>; padre?: HTMLElement; agujero?: () => boolean; lienzo?: HTMLElement;
  monitor?: (key: string) => Monitor | null; tapar?: (key: string, si: boolean) => void }) {
  const pantallas = new Map<string, Una>();
  let css: Css | null = null, cargando: Promise<unknown> | null = null;
  let r3: InstanceType<Css["CSS3DRenderer"]> | null = null;
  const escenaCss = new THREE.Scene();
  const oyentes = new Set<(p: PantallaVista) => void>();
  let ultimoXR = false;
  // H8: the punched hole = a material that writes (0,0,0,0) where it passes the depth test
  const hueco = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: true, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor });
  let conAgujero = false, fondoCuerpo: string | null = null;
  const PUNTEROS = { x: -1, y: -1 };
  // render knows no language: the page hands its translator in (`traducir`); English until then
  let tx = (en: string, _es: string): string => en, lengua = 0;
  /** The four corners of each punched screen on the client, to let the mouse reach the page through the canvas. */
  function cuadrilatero(u: Una, out: { x: number; y: number }[]): boolean {
    const w = u.p.ancho / 2, hh = u.p.alto / 2, v = new THREE.Vector3();
    u.malla.updateWorldMatrix(true, false);
    out.length = 0;
    for (const [x, y] of [[-w, hh], [w, hh], [w, -hh], [-w, -hh]]) {
      v.set(x, y, 0).applyMatrix4(u.malla.matrixWorld).project(h.camera);
      if (v.z > 1 || v.z < -1) return false;
      out.push({ x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight });
    }
    return true;
  }
  function alPuntero(e: PointerEvent): void {
    PUNTEROS.x = e.clientX; PUNTEROS.y = e.clientY;
    if (!conAgujero || !h.lienzo || e.buttons !== 0) return; // a drag that began on the world keeps the canvas
    let dentro = false;
    const q: { x: number; y: number }[] = [];
    for (const u of pantallas.values()) if (u.estado.dom && u.estado.iframe && cuadrilatero(u, q) && puntoEnCuadrilatero(q, e.clientX, e.clientY)) { dentro = true; break; }
    h.lienzo.style.pointerEvents = dentro ? "none" : "";
  }
  if (h.agujero && h.lienzo) addEventListener("pointermove", alPuntero, { capture: true, passive: true });

  const cargar = () => (cargando ??= import("three/addons/renderers/CSS3DRenderer.js").then((m) => {
    css = m as unknown as Css;
    r3 = new css.CSS3DRenderer();
    const capa = r3.domElement;
    capa.id = "web-capa";
    // positioned and FIRST in the body: over the canvas (which is not positioned), under every later positioned HUD
    Object.assign(capa.style, { position: "fixed", left: "0", top: "0", pointerEvents: "none", zIndex: conAgujero ? "-1" : "" });
    (h.padre ?? document.body).prepend(capa);
    r3.setSize(innerWidth, innerHeight);
    addEventListener("resize", () => r3?.setSize(innerWidth, innerHeight));
    for (const u of pantallas.values()) montarDom(u);
  }).catch((e) => { console.warn(`[web] no se pudo cargar CSS3D: ${(e as Error)?.message ?? e}`); }));

  function pintar(u: Una, xr: boolean): void {
    const firma = JSON.stringify([u.p.titulo, u.p.url, u.p.texto, u.p.enmarcar, xr, u.encima, lengua]);
    if (firma === u.firma) return;
    u.firma = firma; u.modoXR = xr;
    const c = u.c, g = c.getContext("2d")!, W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = PAPEL_CSS; g.fillRect(0, 0, W, H);
    g.strokeStyle = CONTORNO_CSS; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    g.fillStyle = LETRA_CSS; g.font = `600 58px ${FUENTE_ESCENA}`; g.fillText(ajustar(g, u.p.titulo, W - 80), 40, 90); // a long title ends in «…»
    g.fillStyle = LETRA2_CSS; g.font = `400 36px ${FUENTE_ESCENA}`; g.fillText(ajustar(g, host(u.p.url), W - 80), 40, 142);
    g.fillStyle = LETRA_CSS; g.font = `400 34px ${FUENTE_ESCENA}`;
    const enVR = u.p.en ? ` ${tx("Someone on a computer can share that tab so it is seen in VR.", "Alguien en un ordenador puede compartir esa pestaña para que se vea en VR.")}` : "";
    const texto = xr ? (u.p.texto || tx("A web page cannot be shown inside VR: open it outside and come back when you like.", "Dentro de VR no se puede mostrar una página web: ábrela fuera y vuelve cuando quieras.")) + enVR
      : u.p.texto || (u.p.enmarcar ? tx("Come closer to use the page.", "Acércate para usar la página.") : tx("This site does not let other pages show it inside: open it in a tab.", "Esta web no deja que otras páginas la muestren dentro: ábrela en una pestaña."));
    const BOTON_H = Math.round(H * 0.2);
    let y = 200;
    for (const l of envolver(g, texto, W - 80)) { if (y > H - BOTON_H - 30) break; g.fillText(l, 40, y); y += 44; }
    if (xr || !u.p.enmarcar) { // the button the VR ray presses (in VR), or the card's hint (PC/phone far away)
      const bx = W * 0.2, by = H - BOTON_H - 24, bw = W * 0.6, bh = BOTON_H;
      g.fillStyle = u.encima ? ACCION_CSS : PAPEL_SUAVE_CSS; g.fillRect(bx, by, bw, bh); // the button under the ray turns to ink
      g.strokeStyle = CONTORNO_CSS; g.lineWidth = 4; g.strokeRect(bx, by, bw, bh);
      g.fillStyle = u.encima ? ACCION_TINTA_CSS : LETRA_CSS; g.font = `600 ${Math.round(Math.min(44, bh * 0.45))}px ${FUENTE_ESCENA}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(xr ? tx("Open outside VR ↗", "Abrir fuera de VR ↗") : `${tx("Open", "Abrir")} ${host(u.p.url)} ↗`, W / 2, by + bh / 2, bw - 20);
      g.textAlign = "start"; g.textBaseline = "alphabetic";
    }
    u.tex.needsUpdate = true;
  }

  function montarDom(u: Una): void {
    if (!css || u.el) return;
    const altoPx = Math.round((PX_ANCHO * u.alto) / u.ancho);
    const el = document.createElement("div");
    el.className = "web-pantalla"; el.dataset.id = u.p.id;
    Object.assign(el.style, { width: `${PX_ANCHO}px`, height: `${altoPx}px`, display: "flex", flexDirection: "column", background: PAPEL_CSS, color: LETRA_CSS, border: `6px solid ${CONTORNO_CSS}`, borderRadius: "10px", boxSizing: "border-box", overflow: "hidden", pointerEvents: "auto", backfaceVisibility: "hidden", font: `28px ${FUENTE_ESCENA}` });
    const barra = document.createElement("div");
    Object.assign(barra.style, { display: "flex", alignItems: "center", gap: "18px", padding: "0 16px", height: `${BARRA_PX}px`, boxSizing: "border-box", background: PAPEL_SUAVE_CSS, flex: "0 0 auto" });
    const t = document.createElement("strong"); t.textContent = u.p.titulo; Object.assign(t.style, { color: LETRA_CSS, fontWeight: "600", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" });
    const hs = document.createElement("span"); hs.textContent = host(u.p.url); Object.assign(hs.style, { color: LETRA2_CSS, flex: "1 1 auto", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" });
    const abrible = enlaceAbrible(u.p.url); // the server's word is not enough: what may not be opened gets no link
    const a = document.createElement("a");
    if (abrible) a.href = u.p.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.className = "web-abrir"; const rotulos: (() => void)[] = [() => { a.textContent = tx("Open in a tab ↗", "Abrir en pestaña ↗"); }];
    Object.assign(a.style, { color: ACCION_TINTA_CSS, background: ACCION_CSS, padding: "6px 14px", borderRadius: "8px", textDecoration: "none", fontWeight: "600", whiteSpace: "nowrap" });
    barra.append(t, hs, ...(abrible ? [a] : []));
    if (abrible && u.p.enmarcar && new URL(u.p.url).origin !== location.origin) {
      const back = document.createElement("button"); back.type = "button"; back.className = "web-return";
      Object.assign(back.style, { font: "inherit", color: "inherit", background: "transparent", border: "2px solid currentColor", borderRadius: "8px", padding: "4px 12px", whiteSpace: "nowrap" });
      rotulos.push(() => { back.textContent = tx("Reopen just for me", "Reabrir solo para mí"); });
      // Discard only this local frame. Visibility and sandbox checks run again on the next draw.
      back.addEventListener("click", () => quitarIframe(u));
      barra.append(back);
    }
    el.append(barra);
    if (!u.p.enmarcar) {
      const tarjeta = document.createElement("div");
      tarjeta.className = "web-tarjeta";
      Object.assign(tarjeta.style, { flex: "1 1 auto", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: "28px", padding: "40px", textAlign: "center" });
      const pt = document.createElement("p"); rotulos.push(() => { pt.textContent = u.p.texto || tx("This site does not let other pages show it inside (its server decides that).", "Esta web no deja que otras páginas la muestren dentro (lo decide su servidor)."); }); Object.assign(pt.style, { margin: "0", fontSize: "40px", lineHeight: "1.3", maxWidth: "1000px" });
      const ga = document.createElement("a");
      if (abrible) ga.href = u.p.url; ga.target = "_blank"; ga.rel = "noopener noreferrer"; ga.className = "web-abrir-grande"; rotulos.push(() => { ga.textContent = `${tx("Open", "Abrir")} ${host(u.p.url)} ↗`; });
      Object.assign(ga.style, { color: ACCION_TINTA_CSS, background: ACCION_CSS, padding: "18px 40px", borderRadius: "14px", textDecoration: "none", fontWeight: "600", fontSize: "48px" });
      tarjeta.append(pt, ...(abrible ? [ga] : []));
      el.append(tarjeta);
    }
    u.rotular = () => { for (const f of rotulos) f(); };
    u.rotular();
    const obj = new css.CSS3DObject(el);
    u.malla.updateWorldMatrix(true, false);
    u.malla.matrixWorld.decompose(obj.position, obj.quaternion, new THREE.Vector3());
    obj.scale.setScalar(u.ancho / PX_ANCHO);
    obj.visible = false;
    escenaCss.add(obj);
    u.el = el; u.obj = obj;
  }
  function ponerIframe(u: Una): void {
    if (!u.el || u.iframe || !u.p.enmarcar || !enlaceAbrible(u.p.url)) return;
    try { if (new URL(u.p.url).origin === location.origin) return; } catch { return; } // never this page's own origin: the sandbox would not hold
    const f = document.createElement("iframe");
    const vid = u.p.reproductor;
    f.src = vid ? vid() : u.p.url; f.title = u.p.titulo; f.className = "web-iframe";
    f.setAttribute("sandbox", SANDBOX);
    f.setAttribute("allow", vid ? PERMISOS_VIDEO : PERMISOS);
    // a video player needs to know which site embeds it (without a Referer YouTube answers «Error 153»): it gets the origin only; any other page gets nothing
    f.setAttribute("referrerpolicy", vid ? REFERER_VIDEO : "no-referrer");
    f.setAttribute("loading", "eager");
    // an explicit height: an iframe in a flex column keeps its default 150 px in some engines
    Object.assign(f.style, { display: "block", width: "100%", height: `${Math.round((PX_ANCHO * u.alto) / u.ancho) - BARRA_PX - 12}px`, border: "0", background: "#ffffff", flex: "0 0 auto" });
    u.el.append(f);
    u.iframe = f;
  }
  function quitarIframe(u: Una): void { u.iframe?.remove(); u.iframe = null; }

  function quitar(id: string): void {
    const u = pantallas.get(id);
    if (!u) return;
    if (u.p.en) h.tapar?.(u.p.en, false);
    h.world.remove(u.malla); u.malla.geometry.dispose(); ((u.malla.userData as { mat?: THREE.Material }).mat ?? (u.malla.material as THREE.Material)).dispose(); u.tex.dispose();
    if (u.obj) { escenaCss.remove(u.obj); u.el?.remove(); }
    pantallas.delete(id);
  }

  /** A content on a monitor: exactly over it (a hair in front), with its size; the page is not reloaded when it moves. */
  function seguir(u: Una): void {
    const m = u.p.en ? h.monitor?.(u.p.en) : null;
    if (!m) return;
    u.vivo = m.enVivo;
    h.tapar?.(u.p.en!, !m.enVivo);
    u.malla.quaternion.copy(m.giro);
    u.malla.position.set(0, 0, DELANTE_M).applyQuaternion(m.giro).add(m.pos);
    u.malla.scale.set(m.ancho / u.p.ancho, m.alto / u.p.alto, 1);
    u.malla.visible = !m.enVivo;
    const antes = u.ancho / u.alto;
    u.ancho = m.ancho; u.alto = m.alto;
    if (!u.el || !u.obj) return;
    if (Math.abs(antes - m.ancho / m.alto) > 0.001) {
      const altoPx = Math.round((PX_ANCHO * m.alto) / m.ancho);
      u.el.style.height = `${altoPx}px`;
      if (u.iframe) u.iframe.style.height = `${altoPx - BARRA_PX - 12}px`;
    }
    u.malla.updateWorldMatrix(true, false);
    u.malla.matrixWorld.decompose(u.obj.position, u.obj.quaternion, escala);
    u.obj.scale.setScalar(m.ancho / PX_ANCHO);
  }

  const escala = new THREE.Vector3(), ojo = new THREE.Vector3(), centro = new THREE.Vector3(), normal = new THREE.Vector3(), frente = new THREE.Vector3();
  return {
    /** Put (or redo) the screen with this id. */
    poner(p: PantallaVista): void {
      const antes = pantallas.get(p.id);
      // Monitor geometry comes from the host. A navigation to the same address only needs a new frame.
      const contenido = (x: PantallaVista) => JSON.stringify([x.url, x.titulo, x.texto, x.enmarcar, x.en,
        ...(x.en ? [] : [x.x, x.y, x.z, x.ry, x.ancho, x.alto])]);
      if (antes && contenido(antes.p) === contenido(p)) {
        if (antes.p.navigation !== p.navigation) quitarIframe(antes);
        antes.p = p;
        return;
      }
      if (antes) quitar(p.id);
      const W = 1024, H = Math.max(256, Math.min(1024, Math.round((W * p.alto) / p.ancho)));
      const { lienzo: c, textura: tex, malla } = crearCartel(W, H, p.ancho, p.alto);
      malla.position.set(p.x, p.y, p.z); malla.rotation.y = (p.ry * Math.PI) / 180;
      malla.name = `web:${p.id}`;
      conDorso(malla); // the card (title, address, text) reads right from behind too
      h.world.add(malla);
      const u: Una = { p, malla, c, tex, ancho: p.ancho, alto: p.alto, vivo: false, firma: "", modoXR: false, encima: false, el: null, obj: null, iframe: null, panel: null as unknown as Panel, estado: { id: p.id, dom: false, iframe: false, tarjeta: !p.enmarcar, motivo: "", dist: Infinity } };
      const BOTON = 0.2 + 24 / H; // the button's band, from the bottom (uv.y)
      u.panel = {
        malla,
        fila: (uv) => (uv.y <= BOTON && uv.y >= 24 / H && uv.x >= 0.2 && uv.x <= 0.8 ? 1 : 0),
        encima: (n) => { const e = n === 1; if (e !== u.encima) { u.encima = e; pintar(u, ultimoXR); } },
        pulsar: (n) => { if (n === 1) for (const f of oyentes) f(u.p); },
      };
      pintar(u, h.enXR());
      seguir(u);
      pantallas.set(p.id, u);
      if (css) montarDom(u); else void cargar();
    },
    quitar,
    /** The page's translator (called again when the language changes): the words of every panel are written anew. */
    traducir(f: (en: string, es: string) => string): void {
      tx = f; lengua++;
      for (const u of pantallas.values()) { pintar(u, ultimoXR); u.rotular?.(); }
    },
    ids: () => [...pantallas.keys()],
    /** Every frame (cheap: a few comparisons per screen; CSS transforms only change when the camera moves). */
    actualizar(): void {
      const xr = h.enXR();
      if (xr !== ultimoXR) { ultimoXR = xr; for (const u of pantallas.values()) pintar(u, xr); }
      if (!pantallas.size) return;
      h.camera.getWorldPosition(ojo); h.camera.getWorldDirection(frente);
      const cajas = h.cajas();
      for (const u of pantallas.values()) {
        seguir(u);
        centro.copy(u.malla.position);
        const dist = ojo.distanceTo(centro);
        normal.set(0, 0, 1).applyQuaternion(u.malla.quaternion);
        const delante = normal.dot(ojo.clone().sub(centro)) > 0.05;                 // you are on its face side
        const enVista = frente.dot(centro.clone().sub(ojo)) > 0;                    // and it is ahead of the camera
        let motivo = "";
        if (u.vivo) motivo = "en directo"; else if (xr) motivo = "xr"; else if (dist > VER_IFRAME_M) motivo = "lejos"; else if (!delante) motivo = "detrás"; else if (!enVista) motivo = "fuera de vista"; else if (tapadoPorCajas(ojo, centro, cajas)) motivo = "tapada";
        const dom = !motivo && !!u.obj;
        if (u.obj) u.obj.visible = dom;
        if (dom) ponerIframe(u); else if (dist > QUITAR_IFRAME_M || xr || u.vivo) quitarIframe(u);
        u.estado = { id: u.p.id, dom, iframe: !!u.iframe, tarjeta: !u.p.enmarcar, motivo: motivo || (u.obj ? "" : "cargando"), dist: Math.round(dist * 10) / 10 };
      }
      // H8: under the canvas (z-index -1, the body's own background let through) while the render says the hole can be punched
      const quiero = !!h.agujero?.() && !xr;
      if (quiero !== conAgujero) {
        conAgujero = quiero;
        if (r3) r3.domElement.style.zIndex = quiero ? "-1" : "";
        if (quiero) {
          fondoCuerpo = document.body.style.background; document.body.style.background = "transparent";
          // the body is a block that would sit over the page layer and catch its clicks: it lets them through, and its children (the canvas, the HUD…) take them back at zero specificity so any rule of theirs still wins
          if (!document.getElementById("web-agujero-css")) { const st = document.createElement("style"); st.id = "web-agujero-css"; st.textContent = ":where(body.web-agujero){pointer-events:none}:where(body.web-agujero)>:where(*){pointer-events:auto}"; document.head.append(st); }
          document.body.classList.add("web-agujero");
        } else { document.body.style.background = fondoCuerpo ?? ""; document.body.classList.remove("web-agujero"); if (h.lienzo) h.lienzo.style.pointerEvents = ""; }
      }
      for (const u of pantallas.values()) {
        const m = u.malla.material;
        const quieroHueco = conAgujero && u.estado.dom && u.estado.iframe;
        if (quieroHueco && m !== hueco) { (u.malla as unknown as { userData: { mat?: THREE.Material } }).userData.mat = m as THREE.Material; u.malla.material = hueco; }
        else if (!quieroHueco && m === hueco) u.malla.material = (u.malla.userData as { mat: THREE.Material }).mat;
      }
      if (r3) { r3.domElement.style.display = xr ? "none" : ""; if (!xr) r3.render(escenaCss, h.camera); }
    },
    /** The VR panels the hands may point at (each screen's button). */
    paneles(): Panel[] { return h.enXR() ? [...pantallas.values()].map((u) => u.panel) : []; },
    /** The page hears «Abrir fuera de VR» on a screen. */
    alAbrirFuera(f: (p: PantallaVista) => void): () => void { oyentes.add(f); return () => oyentes.delete(f); },
    /** For checks: what each screen shows now and why. */
    estado(): EstadoPantalla[] { return [...pantallas.values()].map((u) => u.estado); },
    /** For checks (and agents): where on the screen (client px) a point of the live page lands — `px`, `py` in the
     * page's own CSS pixels (as its getBoundingClientRect says). null = that screen is not showing its page. */
    puntoEnPantalla(id: string, px: number, py: number): { x: number; y: number } | null {
      const u = pantallas.get(id);
      if (!u?.obj || !u.iframe || !u.el || !u.obj.visible) return null;
      const W = PX_ANCHO, H = Math.round((PX_ANCHO * u.alto) / u.ancho), ix = 6, iy = 6 + BARRA_PX; // the border (6 px) and the bar
      const v = new THREE.Vector3(ix + px - W / 2, H / 2 - iy - py, 0); // in the element's px: its matrix scales them to metres
      u.obj.updateMatrixWorld(true);
      v.applyMatrix4(u.obj.matrixWorld).project(h.camera);
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
    },
    /** For checks: is the hole punched now (the page under the canvas)? */
    get agujero(): boolean { return conAgujero; },
    /** For checks: where a screen's VR button sits in the world. */
    botonMundo(id: string): { x: number; y: number; z: number } | null {
      const u = pantallas.get(id);
      if (!u) return null;
      u.malla.updateWorldMatrix(true, false);
      const H = u.c.height, centroPx = H - 24 - Math.round(H * 0.2) / 2, by = u.p.alto / 2 - (centroPx / H) * u.p.alto; // the button's centre
      const v = new THREE.Vector3(0, by, 0.01).applyMatrix4(u.malla.matrixWorld);
      return { x: v.x, y: v.y, z: v.z };
    },
  };
}
