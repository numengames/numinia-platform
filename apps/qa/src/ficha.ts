/**
 * A QA session as the desk keeps it. The sender already strips what must not
 * travel; the desk strips again (defence in depth) and keeps only these
 * fields: nothing from the trace, no audio, no screenshots, no disk paths.
 */

import { z } from 'zod';

export const VEREDICTOS = ['pasa', 'en_parte', 'no_pasa'] as const;
export type Veredicto = (typeof VEREDICTOS)[number];

/** Paths and local addresses never reach the card. */
export function limpiar(text: string): string {
  return text
    .replace(/https?:\/\/(?:127\.0\.0\.1|localhost|0\.0\.0\.0)[^\s]*/gi, '[local]')
    .replace(/(?:\/(?:var|home|tmp|run|mnt|Users)\/[^\s"']+)/g, '[ruta]')
    .replace(/[A-Za-z]:\\[^\s"']+/g, '[ruta]')
    .slice(0, 2000);
}

const texto = z.string().transform(limpiar);

const nota = z.object({
  hora: z.string().max(8),
  t: z.string().max(40),
  dice: texto,
  // Asked of the engine (field `tema`): the key of a check, or "general".
  tema: z.string().max(60).optional(),
});

const aparato = z.object({
  aparato: z.string().max(60).transform(limpiar),
  // The tester's name travels only when it is a person; the page decides.
  quien: z.object({ nombre: z.string().max(80), tipo: z.string().max(20) }).optional(),
  mundo: texto.optional(),
  pruebas: z.array(z.object({ clave: z.string().max(60), veredicto: z.enum(VEREDICTOS) })).max(200),
  probador: z.array(nota).max(500),
});

export const sesion = z.object({
  id: z.string().regex(/^\d{4}-\d{2}-\d{2}-\d{4}$/),
  inicio: z.iso.datetime(),
  // Asked of the engine (field `cerrada`); absent or null = still open.
  cerrada: z.iso.datetime().nullish(),
  motor: z.object({ rama: z.string().max(80), commit: z.string().regex(/^[0-9a-f]{7,40}$/) }),
  aparatos: z.array(aparato).min(1).max(8),
  // The engine's checklist in order, so the desk can say what is next.
  lista: z.array(z.object({ clave: z.string().max(60), titulo: z.string().max(300) })).max(200),
});

export type Sesion = z.infer<typeof sesion>;

/** The first check of the list with no verdict on any device; null when none left. */
export function siguiente(
  lista: readonly { clave: string; titulo: string }[],
  hechas: ReadonlySet<string>,
): { clave: string; titulo: string } | null {
  return lista.find((p) => !hechas.has(p.clave)) ?? null;
}

/** Keys that have a verdict in a session. */
export function conVeredicto(s: Sesion): Set<string> {
  return new Set(s.aparatos.flatMap((a) => a.pruebas.map((p) => p.clave)));
}

const ETIQUETA: Record<Veredicto, string> = {
  pasa: 'pasa',
  en_parte: 'en parte',
  no_pasa: 'no pasa',
};

/** The session as plain Markdown: the same card for people and AIs. */
export function aTexto(s: Sesion, con: { notas: boolean }): string {
  const titulo = new Map(s.lista.map((p) => [p.clave, p.titulo]));
  const out = [
    `# QA ${s.id}`,
    '',
    `- Inicio: ${s.inicio}`,
    `- Cierre: ${s.cerrada ?? 'abierta'}`,
    `- Motor: ${s.motor.rama} @ ${s.motor.commit}`,
  ];
  for (const a of s.aparatos) {
    out.push('', `## ${a.aparato}`, '', `Mundo: ${a.mundo ?? 'sin dato'}`, '');
    if (a.pruebas.length === 0) out.push('Sin veredictos todavía.');
    for (const p of a.pruebas)
      out.push(`- ${titulo.get(p.clave) ?? p.clave}: ${ETIQUETA[p.veredicto]}`);
    if (con.notas && a.probador.length > 0) {
      const grupos = new Map<string, string[]>();
      for (const n of a.probador) {
        const tema = n.tema ?? 'sin tema';
        grupos.set(tema, [...(grupos.get(tema) ?? []), `${n.hora} ${n.dice}`]);
      }
      for (const [tema, lineas] of grupos) {
        out.push('', `### Notas · ${titulo.get(tema) ?? tema}`, '', ...lineas.map((l) => `- ${l}`));
      }
    }
  }
  return `${out.join('\n')}\n`;
}
