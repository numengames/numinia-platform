// constantes: every number of the simulation's feel, its buttons, orders, modes and limits.
import { fx, fxMul, fxSqrt, fxDiv, TICK_HZ } from "../../core/src/index.ts";

export { TICK_HZ };
// The house pace, for worlds whose file does not set one (entorno.json `movimiento`). The full stick walks at 1.6 m/s, a real
// walk (sim 6; people walk at 1.5–2.2 m/s, and the house walk loop reads as a walk up to about this pace: a walk drawn faster is a
// jog), and running is 6 m/s (sim 4, unchanged; was 3 and 6 in sim 4/5, 1.5/4 in sim 3, 4/8 before). A slower walk is still there:
// part of the stick, the person's «Pace» setting (packages/client/src/ritmo.ts), and VR keeps a human 1.5 m/s
// (packages/render/src/vr-paso.ts), all asked for as a shorter push, so the server never sees a new speed.
export const SPEED = fx(2.0);                // walking, metres per second, at full stick (a brisk real walk: sim 8; the brisk-walk clip draws it with one foot always down)
export const STEP = fxDiv(SPEED, fx(TICK_HZ)); // metres per tick at full stick
export const RUN_SPEED = fx(6);              // running (Shift; touch/VR stick at its edge)
export const RUN_STEP = fxDiv(RUN_SPEED, fx(TICK_HZ)); // exactly RUN_SPEED/SPEED x STEP
export const BOUND = fx(2000);               // N1: half-size of the walkable world in metres (was 500; objects and quests already reached ±2000)
export const Y_BOUND = fx(500);              // D-045: heights an order may name (Transform's y range)
export const STICK_MAX = 127;                // input axes are int8

// ---- J2: height. The feel: (gravity 20 m/s², jump height 1.5 m, one more jump in the
// air), written here in fixed point. Vertical speed is kept in metres PER TICK so a tick is two integer additions.
export const GRAVITY = fx(20 / (TICK_HZ * TICK_HZ));          // 20 m/s² = 0.05 m per tick per tick
export const JUMP_HEIGHT = fx(1.5);
export const JUMP_V = fxSqrt(fxMul(2 * GRAVITY, JUMP_HEIGHT)); // v = √(2·g·h) ≈ 0.387 m/tick (7.75 m/s)
/** sim 5: the jump in the air is a share (75 %) of the ground jump's speed. Feel: a second jump at the top of the first reaches
 * about 2.3 m in all (1.5 + 0.84), enough to cross a gap or climb a ledge but not to leave the scene. */
export const AIR_JUMP_V = fxMul(JUMP_V, fx(0.75));
export const FALL_MAX = fx(50 / TICK_HZ);                    // terminal fall speed 50 m/s (matters once M6 has heights)
export const JUMP_BUFFER = 3;  // jump buffer: a press that cannot jump yet (still in the air with the air jump spent) waits up to 3 ticks (150 ms) for the ground and fires on landing

// ---- MOVEMENT FEEL (sim 5): every number that decides how the body feels lives in this block, each with the feel it
// is for. All are integers or Q16.16 (ticks and metres per tick), never read from the clock. A world's own pace
// (`setMovimiento`) changes the top speeds only; these rates stay the same, so a slower pace is reached sooner.
/** Ground acceleration, metres per tick per tick: 20 m/s². Feel: the body leans into a walk instead of teleporting to
 * speed: walking pace (1.6 m/s) in 0.08 s, running pace (6 m/s) in 0.30 s. */
export const GROUND_ACCEL = fx(20 / (TICK_HZ * TICK_HZ));
/** Ground braking, m/tick²: 40 m/s². Feel: a stop is quick but not instant: from a run in 0.15 s (0.3 m), from a walk in
 * 0.10 s. Also used to turn round (the stick against the way you go, or sideways to it), so turning is snappier than starting. */
export const GROUND_BRAKE = fx(40 / (TICK_HZ * TICK_HZ));
/** Flight (jetpack v2): a flying body moves FLY_FACTOR times the walking/running step sideways (walk 2 → 10 m/s, run 6 → 30 m/s at the house pace) and
 * FLY_VERT times when it climbs or descends (6 / 18 m/s); its acceleration and braking are FLY_FACTOR times the ground ones, so it still reaches full speed in
 * about 0.3 s / 1 s. Only while MODO_VOLANDO: a body on its feet steps exactly as before, so the reference fingerprint stands. */
export const FLY_FACTOR = 5, FLY_VERT = 3;
/** A horizontal step longer than this (m), on foot or flying, is walked in pieces no longer than it, so no step jumps over a wall. */
export const FLY_SWEEP_M = fx(0.25);
/** In the air both rates are this share. Feel: you can steer a jump but not stop dead in mid-air (50 %). */
export const AIR_CONTROL = fx(0.5);
/** The most a body carries or moves horizontally in each axis, metres per tick (±2 = 40 m/s, the schema's bounds): the impulse of
 * pushes and pads saturates here however many add up in one tick, and so does the step (own velocity plus impulse). */
export const VEL_MAX = fx(2);
/** Coyote time, ticks: after walking off an edge (not after jumping) the first jump still counts as a ground jump for this
 * long. Feel: 150 ms of mercy; the jump you owe the ledge is still yours, and the jump in the air is kept for later. */
export const COYOTE_TICKS = 3;
/** Variable jump height: gravity multiple while rising with the jump control let go. Feel: a tap is a hop of about 0.5 m,
 * holding it takes the full 1.5 m, and anything between is a height in between (cut at the moment you let go). */
export const JUMP_CUT_GRAVITY = 3;
/** Input buttons (one byte on the wire). JUMP = pressed since the previous input (the page latches taps); RUN = held;
 * BAJAR (H2 historia 4, bit 4 — the two between RUN and it stay free for now) only does something while VOLAR is on
 * (go down instead of gravity); on the ground it is simply ignored, like an unknown button always was. */
export const BTN_JUMP = 1, BTN_RUN = 2, BTN_BAJAR = 8;
/** sim 5 (additive): «the jump control is NOT held». A page that knows (key or button) sets it on every tick the control is up;
 * while the body rises, gravity is JUMP_CUT_GRAVITY times stronger, so a tap hops and holding jumps full height. An input
 * without the bit (bots, agents, VR, replays from before) never cuts a jump. */
export const BTN_JUMP_RELEASED = 16;
/** sim 10: «dash now». The input's stick (mx, mz) then names the heading of the dash (the page sends its last heading, or the camera's
 * front, when the stick is at rest) and does not walk the body on that tick. The sim decides the end point (`impulsar`) and the
 * cooldown, so a client that replays its pending inputs lands exactly where the server did. */
export const BTN_IMPULSO = 32;
/** sim 11 (additive): «climb». Held, with a climbable face within reach (`setTrepar`: the world's switch on and a thing flagged
 * `trepable`), the body goes up the face at TREPAR_V; the stick pushed away from the face goes down instead. Without the bit the
 * stick pushed into a climbable face climbs too (desktop: hold forward against it). Jump lets go. The bit does nothing in a world
 * with the switch off, or away from a climbable face, like any button that does not apply. */
export const BTN_TREPAR = 64;
/** sim 13 (additive): «stay low», a held level. On its feet and on the floor the body lies down (MODO_REPTANDO) and crawls; without the bit it
 * gets up as soon as a standing body fits (postura.ts). The last bit of the button byte. */
export const BTN_REPTAR = 128;
export const BTN_KNOWN = BTN_JUMP | BTN_RUN | BTN_BAJAR | BTN_JUMP_RELEASED | BTN_IMPULSO | BTN_TREPAR | BTN_REPTAR;
/** Inputs are quadruples [entity, mx, mz, buttons]. */
export const INPUT_STRIDE = 4;
/** H2: orders are sextuples [entity, tipo, a, b, c, d] (Int32; positions are Q16.16): the server makes an avatar do
 * something on purpose (D-045's "put somewhere" was the first one). They are applied inside `step`, before the
 * inputs, and a replay carries them tick by tick, so the fingerprint of a run with orders is reproducible; a run
 * with none steps exactly as before. `tipo` ORDER_PONER (1, D-045's quadruple: a,b,c = x,y,z, d unused) puts the
 * avatar there, still (vy 0, jump spent cleared). H2 historias 2-4 add four more, each a branch of ordenes.ts that never
 * moves PONER: QUIETO (2, a = ticks to freeze, 0 unfreezes), EMPUJAR (3, a,b,c = vx,vy,vz m/s), SENTAR (4, a,b,c =
 * seat x,y,z; d = facing, event-only, the sim does not keep it) and VOLAR (5, a = 1 on / 0 off). */
export const ORDER_STRIDE = 6;
export const ORDER_PONER = 1;
export const ORDER_QUIETO = 2;
export const ORDER_EMPUJAR = 3;
export const ORDER_SENTAR = 4;
export const ORDER_VOLAR = 5;
/** sim 10: the dash as an order (agents and the `impulso` intent): a, b = the heading (dx, dz, any size, -127..127 like a stick). Same rules as BTN_IMPULSO. */
export const ORDER_IMPULSO = 6;
/** How an avatar moves besides plain walking (Motion.modo): 0 on its feet, 1 frozen (ORDER_QUIETO), 2 seated
 * (ORDER_SENTAR) or 3 flying (ORDER_VOLAR); sim 13: 4 crawling (BTN_REPTAR) or 5 swimming at the surface (a world with water, `setAgua`). */
export const MODO_PIE = 0, MODO_QUIETO = 1, MODO_SENTADO = 2, MODO_VOLANDO = 3, MODO_REPTANDO = 4, MODO_NADANDO = 5;
/** ORDER_QUIETO's `a`: at most this many ticks (30 s) — freezing longer is punishment, not play (moderation uses
 * its own verbs instead). */
export const QUIETO_MAX = 600;
/** ORDER_EMPUJAR's (vx, vy, vz) is clamped to this magnitude (m/s) before it is turned into impulse: a jump is
 * 7.75 m/s, so 20 is a cannon without leaving the per-tick bounds of `vy` or `BOUND`. */
export const IMPULSO_MAX = fx(20);
/** sim 10: the dash is a short teleport along the ground: it covers IMPULSO_DIST (6 m) in the heading it is given, sweeping the path in
 * IMPULSO_PASO (0.25 m) steps (less than the body is wide, so no wall slips between two steps), and stops where a wall, a too-high ledge
 * or the end of the ground would be (then closes in on that point by halving, like walking into a wall). It ends standing on the
 * ground, never in the air and never inside something. Under IMPULSO_MIN (0.5 m) of room there is no dash and no cooldown. */
export const IMPULSO_DIST = fx(6);
export const IMPULSO_PASO = fx(0.25);
export const IMPULSO_MIN = fx(0.5);
/** Applied inputs (20 Hz) before the same body may dash again: 2 s. Counted in the sim so the owner's prediction counts the same. */
export const IMPULSO_ENFRIA_TICKS = 40;
// sim 12 (additive): jump pads. A pad is a disc on the ground (`setPads`: the trampolin feature's state entries); a body on its feet and on the floor
// inside one, with no cooldown, is thrown up at once, before its input is applied, to the pad's height (v = √(2·g·h), the jump's own formula). The
// server and the owner's prediction run this same code on the same pads, so the takeoff needs no round trip. Feet within PAD_TOL of the pad's top
// count as on it; the same body is thrown again after PAD_ENFRIA_TICKS applied inputs (0.5 s). With no pads (`s.pads` null) nothing here runs.
export const PAD_ENFRIA_TICKS = 10, PADS_MAX = 32, PAD_TOL = fx(0.35);
/** sim 12 (additive): bit 5 of the `pad` column = «thrown by a pad and still in the air»; the low 5 bits are the cooldown. A thrown body's rise is exactly
 * what the pad's height says: the jump cut (BTN_JUMP_RELEASED, which the page sends on every tick the key is up) and a jump press do not shorten it. The flag
 * clears on landing and on taking flight. Without a launch the column is what it was. */
export const PAD_VUELO = 32, PAD_CUENTA = 31;
/** The flat pad table: [x, y, z, radius, vy, ix, iz] per pad (Q16.16; vy in m/tick, ix/iz the sideways boost in m/tick). */
export const PAD_STRIDE = 7;
export const NO_ORDERS = new Int32Array(0);

/** Halvings that bring a blocked move up to the obstacle (2⁻⁶ of the move: under 5 mm at the fastest pace a world may set). */
export const CONTACTO_PASOS = 6;
// ---- U10: solid things (a boolean on a placed thing). World geometry, like the ground: NOT part of the state's
// fingerprint (both sides build it from the same shared state). Boxes are axis-aligned, Q16.16:
// [x0, y0, z0, x1, y1, z1] per box. An avatar is a column RADIUS wide and HEIGHT tall; it climbs ledges up to STEP_UP.
export const BODY_RADIUS = fx(0.35);
export const BODY_HEIGHT = fx(1.7);
export const STEP_UP = fx(0.4);
// ---- sim 13: crawling and swimming (postura.ts). Neither runs in a world without water and for a body that never sends BTN_REPTAR.
/** How tall a crawling body is for walls and ceilings, and its top pace (0.9 m/s; never above the world's own walking pace). Same footprint. */
export const REPTAR_ALTO = fx(0.8);
export const REPTAR_STEP = fxDiv(fx(0.9), fx(TICK_HZ));
/** Water this deep over the feet floats a body: it is also how far under the surface its feet hang, so the head is out. A swimmer whose
 * floor comes up to NADAR_HACE_PIE under the surface stands again; the gap between the two keeps a shore from flickering. */
export const NADAR_CALADO = fx(1.2), NADAR_HACE_PIE = fx(1);
/** Swimming pace, and with the run button (1.2 / 2 m/s; never above the world's own walking / running pace). */
export const NADAR_STEP = fxDiv(fx(1.2), fx(TICK_HZ)), NADAR_RAPIDO_STEP = fxDiv(fx(2), fx(TICK_HZ));
/** Buoyancy: the fastest a swimmer rises or settles to its floating height (2 m/s) and how much its vertical speed changes per tick. */
export const NADAR_FLOTA_V = fxDiv(fx(2), fx(TICK_HZ)), NADAR_EMPUJE = 2 * GRAVITY;
export const SOLIDS_MAX = 512;
/** N1b: walking off a ledge this low (a stair step going down) keeps you on the ground instead of falling (Rapier's
 * «snap-to-ground»): no «in the air» flicker on every step. A jump is never snapped. */
export const SNAP_DOWN = fx(0.45); // boxes the simulation looks at (the nearest are not chosen: the first 512)
