// Only speech templates travel with the agent, not the editor or the feature declaration.
import type { DisparadorFrase } from "./cable-frase.ts";
import { VOZ_ES } from "./cable-frases.es.ts";
type Voz = Record<keyof typeof VOZ_ES, string>;
type Paso = Record<string, unknown>;

export function pausaAntes(r: Paso, t: Voz): string {
  const s = r.espera;
  return typeof s === "number" && Number.isFinite(s) && s > 0 ? t["cadena.espera"].replace("{s}", String(s)) : "";
}

/** Plain, untrusted text; interpolation never expands a name twice. */
export function narrarCadena(d: DisparadorFrase, t: Voz = VOZ_ES, aviso?: (r: Paso) => string): string {
  const llenar = (s: string, r: Paso) => s.replace(/\{(\w+)\}/g, (_, k) => String(r[k] ?? "").replace(/\s+/g, " ").trim());
  const pasos = (rs: Paso[]) => rs.map((r, i) => {
    r ??= {};
    const a = r.accion, pausa = i && pausaAntes(r, t);
    const clave = a === "da_paso" ? "cadena.avanza" : a === "mueve" && r.lado ? "accion.mueve_lado"
      : a === "explota" && r.objeto ? "accion.explota_objeto" : `accion.${a}` as keyof Voz;
    return `${pausa ? pausa + "; " : ""}${i + 1}, ${llenar(t[clave] ?? t["accion.desconocida"], r)}${aviso?.(r) ?? ""}`;
  }).join("; ");
  const inicio = t[`cuando.${d.tipo}` as keyof Voz] ?? t["cuando.otro"];
  let frase = `${llenar(inicio.slice(0, -1), d)}: ${pasos(d.receptores as Paso[])}.`;
  if (d.tipo === "zona" && Array.isArray(d.alSalir) && d.alSalir.length) frase += ` ${t["cadena.salida"]}: ${pasos(d.alSalir)}.`;
  if (d.unSoloUso) frase += ` ${t["extra.unSoloUso"]}`;
  else if (d.cooldown) frase += ` ${t[d.tipo === "boton" ? "cadena.otra" : "cadena.nuevo"]}: ${d.cooldown} s.`;
  return frase;
}
