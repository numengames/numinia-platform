// The collision ground of one instance, all one tree in `sim.mesh`: the seeded terrain of naturaleza.json (N5), the world's
// .glb mesh (M6), the flat floor or its absence, and from them the void under the world and where people appear.
import { fx } from "../../core/src/index.ts";
import { setMesh, groundHeight, PISO_SIN_SUELO, sinSueloDelEstado, SUELO_MINIMO_SIN_SUELO, discoDelEstado, setDisco, setLeyes, SUELO_MINIMO_DISCO, aguaDelEstado, zonasAguaDelEstado, setAgua } from "../../sim/src/index.ts";
import type { SimState, SpawnArea, Bvh } from "../../sim/src/index.ts";
import { terrenoDelEstado, terrenoMalla, claveTerreno, combinarMallas, sueloMinimoTerreno } from "../../sim/src/terreno-malla.ts";
import type { TerrenoMalla } from "../../sim/src/terreno-malla.ts";
import { elegirMalla, textoMallaDeMas, textoMallaSinSitio } from "../../sim/src/colision-glb.ts";
import type { ServerRuntime } from "../../feature/src/index.ts";
import { avisoSueloElevado } from "./suelo-elevado.ts";
import { entradasMalla, huellaMalla } from "./opciones.ts";
import type { InstanceOptions, Suelo } from "./opciones.ts";

/** What the ground needs from its instance. */
export type TerrenoContexto = {
  readonly sim: SimState;
  readonly opts: InstanceOptions;
  features(): Pick<ServerRuntime, "stateVersion" | "allState">; // asked each time: the runtime is built after the ground
  players(): readonly number[];
  asentar(entity: number, x: number, y: number, z: number): void; // B4: queue the order that puts them there (Q16.16)
};

export class Terreno {
  private readonly ctx: TerrenoContexto;
  constructor(ctx: TerrenoContexto) { this.ctx = ctx; }
  terreno: TerrenoMalla | null = null;
  private terrenoVersion = -1;
  /** The world has no ground (entorno `suelo: "ninguno"`): the mesh has no flat floor under it, like a terrain, and the void is 100 m down unless the world says. */
  private sinSuelo = false;
  /** The flat floor is a disc of this radius (m; entorno `suelo.forma: "disco"`, 0 = endless): past it people fall and come back at the spawn point. */
  private disco = 0;
  private mallaGlb: Bvh | null = null;
  /** N5: follows the shared state's «naturaleza:mundo»: builds the terrain mesh from `alturaEn` (a few ms, once per change of the
   * world's numbers, never inside `step`) and merges it with the GLB mesh. A world without naturaleza.json never gets here:
   * one comparison per state change, `sim.mesh` untouched, the flat-ground path (and the reference fingerprint) as before. */
  sincronizarTerreno(): void {
    const v = this.ctx.features().stateVersion;
    if (v === this.terrenoVersion) return;
    this.terrenoVersion = v;
    const sin = sinSueloDelEstado(this.ctx.features().allState()), cambioSuelo = sin !== this.sinSuelo; // entorno `suelo: "ninguno"`: no flat floor
    this.sinSuelo = sin;
    const radio = discoDelEstado(this.ctx.features().allState());
    if (radio !== this.disco) { this.disco = radio; setDisco(this.ctx.sim, radio); }
    setLeyes(this.ctx.sim, this.ctx.features().allState());
    setAgua(this.ctx.sim, aguaDelEstado(this.ctx.features().allState()), zonasAguaDelEstado(this.ctx.features().allState())); // entorno `agua`: null = no water; its zones, null = everywhere
    const m = terrenoDelEstado(this.ctx.features().allState());
    const clave = m ? claveTerreno(m) : null;
    if (clave === (this.terreno?.clave ?? null)) { if (cambioSuelo) this.aplicarMalla(); return; }
    this.terreno = m ? terrenoMalla(m) : null;
    this.aplicarMalla();
    this.asentarAvatares();
    if (this.terreno) this.ctx.opts.log?.(`naturaleza: colisión del terreno lista (${this.terreno.triangulos} triángulos, celdas de ${m!.tamano / this.terreno.celdas} m, alturas ${this.terreno.hmin.toFixed(1)} a ${this.terreno.hmax.toFixed(1)} m)`);
  }
  /** B4: the ground changed under the people already here (the nature off, the base on…): whoever is now UNDER it is put on it, or they would fall
   * forever. Whoever is above is left alone (falls by itself). Done with `ORDER_PONER`, like D-045's return: queued for the next step, recorded in the
   * replay with the inputs, so the fingerprint stays deterministic (the order is a function of the mesh and the positions at that tick). */
  private asentarAvatares(): void {
    const s = this.ctx.sim, ref = fx((this.terreno?.hmax ?? 1) + 1);
    for (const e of this.ctx.players()) {
      if (!s.world.alive[e] || !s.tf.has[e]) continue;
      const x = s.tf.cols.x[e], z = s.tf.cols.z[e], h = groundHeight(x, z, s, ref);
      if (s.tf.cols.y[e] >= h) continue;
      this.ctx.asentar(e, x, h, z);
    }
  }
  /** The GLB mesh and the terrain are ONE tree for the sim; with a terrain there is no flat floor under it (`piso`). */
  private aplicarMalla(): void {
    setMesh(this.ctx.sim, combinarMallas(this.mallaGlb, this.terreno?.bvh ?? null), this.terreno || this.sinSuelo ? PISO_SIN_SUELO : 0);
  }
  /** D-045: the world's void, or (naturaleza on, world gives none) a little under the lowest ground, so a fall off the map comes back. */
  sueloEfectivo(): Suelo | null {
    const base = this.ctx.opts.suelo ?? (this.terreno ? { minimo: sueloMinimoTerreno(this.terreno.hmin), vuelta: null } : this.sinSuelo ? { minimo: SUELO_MINIMO_SIN_SUELO, vuelta: null } : null);
    if (!this.disco) return base;
    // a disc world: under the world's `sueloMinimo` (default −50 m) whoever fell off the edge comes back at the spawn point (the centre of
    // `aparicion`, or of the house square), always there; the world's own `vuelta` wins
    const a = this.ctx.opts.aparicion ?? this.aparicionTerreno();
    return { minimo: base?.minimo ?? SUELO_MINIMO_DISCO, vuelta: base?.vuelta ?? { x: a?.x ?? 0, y: 0, z: a?.z ?? 0, siempre: true } };
  }
  /** N5: with naturaleza on and no `aparicion` in the world, people appear inside the flat plaza (its disc, 60 % of the radius so the square's corners stay in). */
  aparicionTerreno(): SpawnArea | null {
    return this.terreno ? { x: 0, z: 0, radio: this.terreno.mundo.base ? 3 : this.terreno.mundo.plaza * 0.6 } : null; // H2: the espacio base is born at spawnBase() (0, 0), a few metres around it
  }
  private mallaVersion = -1;
  private mallaBuilding = false;
  /** D2: `huellaMalla` of the last build started (null = none yet: the first change always builds, as before). */
  private mallaHuella: string | null = null;
  /** D2: the last build could not read some file, or threw: the next change of any kind builds again. */
  private mallaReintentar = false;
  /** Rebuilds a mesh started (bench / tests: how often the world's mesh is redone). */
  mallasConstruidas = 0;
  /** M6 h8 + D2: the state moved on since the last look. Rebuild the mesh only if what it is made of changed
   * (`huellaMalla`) or the last build left something out; otherwise just remember this version. */
  private quizaMalla(): void {
    this.mallaVersion = this.ctx.features().stateVersion;
    const entradas = entradasMalla(this.ctx.features().allState()), huella = huellaMalla(entradas);
    if (huella === this.mallaHuella && !this.mallaReintentar) return;
    this.mallaHuella = huella; this.mallaReintentar = false;
    this.avisarMallaDeMas(entradas);
    this.reconstruirMalla(entradas);
  }
  /** Called once a tick: looks again only when the shared state moved on and no build is in flight. */
  mallaAlDia(): void {
    if (this.ctx.opts.construirMalla && !this.mallaBuilding && this.ctx.features().stateVersion !== this.mallaVersion) this.quizaMalla(); // M6 h8, D2: only if a malla entry changed
  }
  private mallaSobraDicho = "";
  /** Says which `malla` things the builder leaves out (`elegirMalla`), once per different list. */
  private avisarMallaDeMas(entradas: [string, Record<string, unknown>][]): void {
    const { fuera } = elegirMalla(entradas), dice = fuera.length ? `[malla] ${textoMallaDeMas(fuera)}` : "";
    if (dice && dice !== this.mallaSobraDicho) this.ctx.opts.log?.(dice);
    this.mallaSobraDicho = dice;
  }
  private mallaSinSitioDicho = "";
  /** Says which `malla` things did not fit in the mesh's total, once per different list. */
  private avisarMallaSinSitio(fuera: readonly string[]): void {
    const dice = fuera.length ? `[malla] ${textoMallaSinSitio(fuera)}` : "";
    if (dice && dice !== this.mallaSinSitioDicho) this.ctx.opts.log?.(dice);
    this.mallaSinSitioDicho = dice;
  }
  /** M6 h8: rebuilds the world's collision mesh off the tick (async: fetching and parsing .glb files is not a 20 Hz
   * job). Captures the state version before starting; if the state moved on again while building, the next tick's
   * check (`stateVersion !== mallaVersion`) sees it and looks again — never two builds in flight at once. Not part
   * of the fingerprint: `setMesh` is the same no-op-on-replay side door `setSolids` already uses for U10's boxes. */
  private reconstruirMalla(entradas: [string, Record<string, unknown>][]): void {
    const construir = this.ctx.opts.construirMalla!;
    this.mallaBuilding = true; this.mallasConstruidas++;
    construir(entradas)
      .then((mesh) => { this.mallaGlb = mesh; this.aplicarMalla(); this.avisarMallaSinSitio(construir.sinSitio?.() ?? []); if (construir.faltaAlgo?.()) this.mallaReintentar = true; else { const dice = this.avisoDeSuelo(mesh); if (dice && !this.sueloDicho.has(dice)) { this.sueloDicho.add(dice); this.ctx.opts.log?.(dice); } } }) // N5: GLB mesh + terrain = one tree
      .catch((e) => { this.mallaReintentar = true; this.ctx.opts.log?.(`[malla] no se pudo construir la malla del mundo: ${String((e as Error)?.message ?? e)}`); })
      .finally(() => { this.mallaBuilding = false; });
  }
  private readonly sueloDicho = new Set<string>();
  /** A02-M8: what the world's creator is told about a raised model floor (suelo-elevado.ts), for the server's log and the
   * world check. With a terrain people already stand on it. */
  avisoDeSuelo(malla: Bvh | null): string | null {
    return !malla || terrenoDelEstado(this.ctx.features().allState()) ? null : avisoSueloElevado(malla, this.ctx.opts.aparicion ?? null);
  }
}
