// clave, the page's pure part: HOW a written answer is typed here, decided by what the device can do (never by its name).
//   html         on a flat screen: a real text box (label, Enter sends, Esc closes) — a phone's own keyboard opens by itself.
//   sistema      in an immersive session whose runtime offers its system keyboard (`XRSession.isSystemKeyboardSupported`): focus the same text box.
//   teclado-vr   in an immersive session without it (or when it did not take the focus): the in-world keyboard in the VR panel.
// There is NO multiple-choice fallback: the answer is always typed. Dictation is a later piece.
export type FormaDeResponder = "html" | "sistema" | "teclado-vr";
export type CapacidadesResponder = { inmersivo: boolean; tecladoSistema: boolean };

export function formaDeResponder(c: CapacidadesResponder, sistemaFallo = false): FormaDeResponder {
  if (!c.inmersivo) return "html";
  return c.tecladoSistema && !sistemaFallo ? "sistema" : "teclado-vr";
}
