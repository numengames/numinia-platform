// The one way to the reader (lector.ts), shared by the dialogue box and the book: a stylesheet that failed through one is
// asked for again through either.
import { conSusHojas } from "./hojas.ts";

export const cargarLector = conSusHojas(() => import("./lector.ts"));
