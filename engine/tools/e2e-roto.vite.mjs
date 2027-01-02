// The sabotage switch of the legs' runner (`node tools/piernas.mjs … --romper`): the page's own vite config, but its
// entry module throws. Nothing in the tree changes. It exists to show that the group goes red when the page is broken.
import config from "../apps/plaza/vite.config.mjs";

const romper = {
  name: "numinia-e2e-roto",
  enforce: "pre",
  transform: (_code, id) => (id.split("?")[0].endsWith("/apps/plaza/main.ts") ? { code: 'throw new Error("e2e sabotage: the page is broken on purpose");', map: null } : null),
};

// Two narrower sabotages (E2E_ROMPER=nombre|vr with --romper): a button loses its name; the headset is asked for a
// session it does not have. A sabotage that finds nothing to break fails loudly instead of passing as «green».
const cambiar = (texto, antes, despues) => {
  if (!texto.includes(antes)) throw new Error(`e2e sabotage: nothing to break, «${antes}» is gone`);
  return texto.replace(antes, despues);
};
// the bar's buttons lose their words and labels while the page runs (the code writes them, so the source is not enough)
const BORRAR = `setInterval(() => { for (const id of ["misiones", "inventario-abrir", "menu-abrir"]) { const b = document.getElementById(id); if (!b) continue; for (const a of ["aria-label", "aria-labelledby", "title", "data-tip"]) b.removeAttribute(a); if (b.textContent) b.textContent = ""; } }, 50);`;
const sinNombre = {
  name: "numinia-e2e-sin-nombre",
  transform: (code, id) => (id.split("?")[0].endsWith("/apps/plaza/main.ts") ? { code: `${code}\n${BORRAR}`, map: null } : null),
};
const sinVR = {
  name: "numinia-e2e-sin-vr",
  enforce: "pre",
  transform: (code, id) => (id.split("?")[0].endsWith("/packages/render/src/vr.ts") ? { code: cambiar(code, 'requestSession("immersive-vr"', 'requestSession("sabotaged"'), map: null } : null),
};
const roto = { nombre: sinNombre, vr: sinVR }[process.env.E2E_ROMPER] ?? romper;

export default { ...config, plugins: [roto, ...config.plugins] };
