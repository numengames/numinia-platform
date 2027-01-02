// contacto-politica: the pure rules of the contact shadows (contacto.ts). No three.js, no DOM (test/contacto.test.ts).
import type { Nivel } from "./calidad.ts";

/** Instances written at most and how far (m) from the eye they reach, by tier. Each body or thing takes one, or two without live shadows. */
export const CONTACTO: Record<Nivel, { tope: number; hastaM: number }> = {
  A: { tope: 128, hastaM: 40 }, B: { tope: 64, hastaM: 25 }, C: { tope: 64, hastaM: 25 }, D: { tope: 32, hastaM: 15 },
};
/** A base higher than this (m) over the floor leaves no contact. */
export const ALTO_MAX_M = 1.5;
/** Wider than this (m) it is a floor, a room or a building: a filled patch would darken its inside. */
export const LADO_MAX_M = 4;
/** Lower than this (m) it is a rug or a plate: nothing to ground. */
export const GRUESO_MIN_M = 0.08;
/** The longest soft projection (m), so a low sun does not draw a street-long streak. */
export const COLA_MAX_M = 2.4;

/** Darkness (0–1) and blur (m) of the contact of a base `alto` m over the floor. With the live shadow map on it only fills the gap under the feet. */
export function contactoDe(alto: number, conMapa: boolean): { fuerza: number; blando: number } {
  const h = Math.max(0, alto), q = Math.max(0, 1 - h / ALTO_MAX_M);
  return { fuerza: (conMapa ? 0.58 : 0.62) * q * q, blando: 0.22 + 0.35 * Math.min(1, h) };
}

/** The soft projection away from the light: length (m) and darkness; darkness 0 = none (weak light, or a light overhead). `luzY` = the height of the unit direction towards it. */
export function colaDe(altura: number, luzY: number, intensidad: number): { largo: number; fuerza: number } {
  const y = Math.min(1, Math.max(0.05, luzY)), largo = Math.min(COLA_MAX_M, (altura * Math.sqrt(1 - y * y)) / y);
  return { largo, fuerza: largo < 0.15 ? 0 : 0.34 * Math.min(1, Math.max(0, intensidad) / 2) };
}

/** 1 near, 0 at the reach: contacts fade out instead of popping. */
export const porDistancia = (d: number, hasta: number): number => Math.min(1, Math.max(0, (hasta - d) / (hasta * 0.25)));
