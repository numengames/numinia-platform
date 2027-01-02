// LIM1 (principle 3, «a limit nobody can check is a promise»): every limits.json row whose value IS a constant of the code
// is read from that constant and compared. A row proven this way is `config` (or `measured`, when a test also measures it),
// never `estimated`; and a `config` row that nothing here covers fails, so the word keeps meaning something.
// What this test does NOT do: measure anything. A number that needs a device, a run or a study stays `estimated`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { TICK_HZ, SOLIDS_MAX, BOUND, QUIETO_MAX, IMPULSO_MAX } from "../packages/sim/src/index.ts";
import { FX_ONE } from "../packages/core/src/index.ts";
import { SEGURO_CADA, ORDENES_TICK_MAX, SITIO_CADA } from "../packages/instance/src/index.ts";
import { SNAPSHOT_EVERY, SAMPLE_MS, MAX_BODY, PRESENTARSE_MS } from "../packages/server/src/server.ts";
import { SNAPSHOT_EVERY as BENCH_SNAPSHOT_EVERY } from "../packages/server/src/bench.ts";
import { TICKS_SEGUIDOS_MAX } from "../packages/server/src/bucle.ts";
import { AFORO_MAX } from "../packages/server/src/aventura.ts";
import { HERENCIA_MIN, IDENTIDADES_IP_MIN, SUBIDAS_IP_HORAS, SUBIDAS_IP_MB } from "../packages/server/src/origen.ts";
import { CONEXIONES_POR_IP_DEFECTO } from "../packages/server/src/tope-ip.ts";
import { INACTIVO_MIN_DEFECTO, AVISO_INACTIVO_MS } from "../packages/server/src/inactividad.ts";
import { VACIO_MIN_MAX } from "../packages/server/src/dormir.ts";
import { VACIO_MIN_PORTERO, ARRANQUE_MS, RESPUESTA_MS } from "../packages/server/src/portero-proceso.ts";
import { CLIP_QA_MAX_MB, CLIPS_QA_TOTAL_MB } from "../packages/server/src/clips-qa.ts";
import { VOZ_QA_MAX_MB, VOZ_QA_TOTAL_MB } from "../packages/server/src/voz-qa.ts";
import { XR_ESCALA_SUELO } from "../packages/render/src/regulador-xr.ts";
import { APP_JSON_MAX, APP_MAIN_MAX, APP_ACTIVOS_MAX, APP_ACTIVOS_MB, APP_PROPIEDADES_MAX, APP_EVENTOS_MAX, APPS_MAX } from "../packages/server/src/apps.ts";
import { GUION_BUFERES_MB, GUION_DATOS_MAX, GUION_EMITIR_S, GUION_PAUSA_MAX_MS, GUION_REGISTRO_S } from "../packages/server/src/guion.ts";
import { GUIONES_MAX, GUION_CPU_MS, GUION_CARGA_MS, GUION_MEMORIA_MB, APP_SUCESOS_S, APP_VERBOS_S } from "../packages/server/src/apps-ejecutar.ts";
import { SALTOS_APP_MAX } from "../packages/feature/src/enlace-apps.ts";
import { VOZ_RADIO_M, VOZ_TOPE } from "../packages/net/src/voz.ts";
import { IMAGEN_PX, TOPE_PARTICULAS, LUCES_FUEGO } from "../packages/render/src/calidad.ts";
import { CONTACTO } from "../packages/render/src/contacto-politica.ts";
import { PROPUESTA_FICHEROS_MAX, PROPUESTA_FICHERO_MAX, PROPUESTA_TOTAL_MAX } from "../packages/agent/src/proponer-mcp.ts";
import { createPower } from "../packages/render/src/power.ts";
import type { Caps } from "../packages/render/src/power.ts";
import { VELOCIDAD_MAX } from "../packages/render/src/vr-paso.ts";
import { CUPO_VRM, VRM_HASTA_M, ANIMAR_HASTA_M, TRIANGULOS_MAX } from "../packages/render/src/avatares-politica.ts";
import { ACTIVAS_MAX } from "../features/misiones/maquina.ts";
import { LIM as LIM_MISIONES } from "../features/misiones/formato.ts";
import { TEXTO_MAX as CHAT_TEXTO_MAX, NOMBRES_M, NOMBRES_MAX } from "../features/chat/feature.ts";
import { FUNDIDO_MS } from "../features/suelo/feature.ts";
import { ESPACIO_OBJETOS_MAX, ESPACIO_INVITADOS_MAX } from "../features/espacios/feature.ts";
import { SITIOS_MAX } from "../features/asiento/feature.ts";
import { ALTURA_MAX_M, EMPUJE_MAX_M_S, PLATAFORMAS_MAX } from "../features/trampolin/feature.ts";
import { CAPSULAS_MAX } from "../features/capsulas/feature.ts";
import { AGUA_ZONAS_MAX } from "../features/entorno/feature.ts";
import { ARMARIOS_MAX, ASPECTOS_MAX, ZONAS_MAX } from "../features/aspecto/feature.ts";
import { PAGINAS_MAX as LECTURA_PAGINAS_MAX, PAGINA_CARACTERES_MAX as LECTURA_CARACTERES_MAX, LECTURAS_MAX } from "../features/lectura/feature.ts";
import { CONTADORES_MAX } from "../features/contadores/feature.ts";
import { LIM as LIM_INVENTARIO, BOLSA_HUECOS } from "../features/inventario/reglas.ts";
// AC-M8B imports 1
import * as sim from "../packages/sim/src/index.ts";
import * as inst from "../packages/instance/src/index.ts";
import { PRESUPUESTO_NATURALEZA } from "../packages/render/src/naturaleza/niveles.ts";
import { TOPE_ONDAS } from "../packages/render/src/reactivo.ts";
import { HUELLAS_HIERBA } from "../packages/render/src/naturaleza/estela-hierba.ts";
import { PERMANENCIA_MS } from "../packages/render/src/multitud-politica.ts";
import { TRAZO } from "../packages/net/src/ficheros.ts";
// @ts-expect-error: a .mjs tool without types
import { topeBr } from "../tools/tamano.mjs";
// A number written in a file that exports no constant (a gate, a test, a module-private const): read from its text.
const lit = (file: string, re: RegExp): number => Number(readFileSync(file, "utf8").match(re)?.[1]?.replaceAll("_", ""));
// AC-M8B imports 2
import { TRIANGULOS_MAX_MALLA, MALLA_OBJETOS_MAX, MALLA_TRIANGULOS_MAX } from "../packages/sim/src/colision-glb.ts";
import * as fich from "../packages/net/src/ficheros.ts";
import * as panta from "../packages/net/src/pantalla.ts";
import * as objetos from "../features/objetos/feature.ts";
import { TRAZOS_TRIANGULOS_MAX } from "../packages/render/src/trazo.ts";
import { TRAZO_SIN_COLOCAR_MIN } from "../packages/server/src/subidas.ts";
// AC-M8B imports 3
import { PASE_MAX, WS_FRAME_MAX, IDENTIDAD_MAX, REPORT_MAX, VOZ_TRAMA_MAX } from "../packages/net/src/index.ts";
import * as feat from "../packages/feature/src/index.ts";
import * as chat from "../features/chat/feature.ts";
import { EFECTO_MAX_BYTES } from "../features/sonido/mundo.ts";
import { BLOQUEOS_MAX } from "../packages/server/src/roles-mundo.ts";
import { TOPE_S } from "../packages/client/src/graboso.ts";
import { TOKEN_DAYS } from "../packages/instance/src/identidad.ts";
import { AJUSTES_POR_FUNCION_MAX } from "../packages/feature/src/ajustes.ts";
import { GUARDADOS_MAX } from "../packages/client/src/ajustes.ts";
import { VER_MIN_MS, VER_PNG_MAX_BYTES } from "../packages/agent/src/ver-mcp.ts";
import { PUBLICA_CADA_TICKS, SEGUNDOS_MAX, EQUIPOS_MAX } from "../features/contadores/feature.ts";

type Row = { axis: string; scope: string; key: string; value: unknown; state: string; source?: string; test?: string };
const lim = JSON.parse(readFileSync("limits.json", "utf8")) as { limits: Row[] };
const row = (axis: string, scope: string, key: string): Row | undefined => lim.limits.find((e) => e.axis === axis && e.scope === scope && e.key === key);

// What the page decides for a device class, read through the real policy (pure: fake capabilities, no browser).
const ESCRITORIO: Caps = { coarsePointer: false, saveData: false, deviceMemoryGB: 8, dpr: 3 };
const MOVIL: Caps = { coarsePointer: true, saveData: false, deviceMemoryGB: 4, dpr: 3 };
const MOVIL_VIEJO: Caps = { coarsePointer: true, saveData: false, deviceMemoryGB: 2, dpr: 3 };
const politica = (c: Caps) => { const p = createPower(c); return { fps: p.targetFps(true), quieto: p.targetFps(false), ratio: p.pixelRatio() }; };

type Cobertura = { axis: string; scope: string; key: string; file: string; name: string; read: () => unknown };
const any = (key: string, file: string, name: string, read: () => unknown): Cobertura => ({ axis: "any", scope: "all", key, file, name, read });
const nivel = (scope: string, key: string, file: string, name: string, read: () => unknown): Cobertura => ({ axis: "device", scope, key, file, name, read });
const SIM = "packages/sim/src/index.ts", INST = "packages/instance/src/index.ts", SERVER = "packages/server/src/server.ts";
const APPS = "packages/server/src/apps.ts", GUION = "packages/server/src/guion.ts", EJEC = "packages/server/src/apps-ejecutar.ts", VOZ = "packages/net/src/voz.ts";
const CALIDAD = "packages/render/src/calidad.ts", POWER = "packages/render/src/power.ts", AVAT = "packages/render/src/avatares-politica.ts";

const TABLA: Cobertura[] = [
  // simulation and server
  any("tick_rate", SIM, "TICK_HZ", () => TICK_HZ),
  any("lectura_paginas_max", "features/lectura/feature.ts", "PAGINAS_MAX", () => LECTURA_PAGINAS_MAX),
  any("lectura_pagina_caracteres_max", "features/lectura/feature.ts", "PAGINA_CARACTERES_MAX", () => LECTURA_CARACTERES_MAX),
  any("lecturas_max", "features/lectura/feature.ts", "LECTURAS_MAX", () => LECTURAS_MAX),
  any("ticks_in_a_row_max", "packages/server/src/bucle.ts", "TICKS_SEGUIDOS_MAX", () => TICKS_SEGUIDOS_MAX),
  any("snapshot_rate", SERVER, "SNAPSHOT_EVERY", () => TICK_HZ / SNAPSHOT_EVERY),
  any("feature_saved_loss_on_crash", SERVER, "SAMPLE_MS", () => SAMPLE_MS / 1000),
  any("session_spot_saved_loss_on_crash", INST, "SITIO_CADA", () => SITIO_CADA / TICK_HZ),
  any("safe_spot_interval", INST, "SEGURO_CADA", () => SEGURO_CADA / TICK_HZ),
  any("ordenes_tick_max", INST, "ORDENES_TICK_MAX", () => ORDENES_TICK_MAX),
  any("quieto_max_s", SIM, "QUIETO_MAX", () => QUIETO_MAX / TICK_HZ),
  any("impulso_max_ms", SIM, "IMPULSO_MAX", () => IMPULSO_MAX / FX_ONE),
  any("world_half_size", SIM, "BOUND", () => BOUND / FX_ONE),
  any("solidos_max", SIM, "SOLIDS_MAX", () => SOLIDS_MAX),
  any("world_people_cap", "packages/server/src/aventura.ts", "AFORO_MAX", () => AFORO_MAX),
  any("connections_per_ip", "packages/server/src/tope-ip.ts", "CONEXIONES_POR_IP_DEFECTO", () => CONEXIONES_POR_IP_DEFECTO),
  any("identify_within_ms", SERVER, "PRESENTARSE_MS", () => PRESENTARSE_MS),
  any("sanction_inherited_min", "packages/server/src/origen.ts", "HERENCIA_MIN", () => HERENCIA_MIN),
  any("new_identities_per_ip_min", "packages/server/src/origen.ts", "IDENTIDADES_IP_MIN", () => IDENTIDADES_IP_MIN),
  any("upload_per_ip_max", "packages/server/src/origen.ts", "SUBIDAS_IP_MB", () => SUBIDAS_IP_MB),
  any("upload_per_ip_window_h", "packages/server/src/origen.ts", "SUBIDAS_IP_HORAS", () => SUBIDAS_IP_HORAS),
  any("visitor_idle_min", "packages/server/src/inactividad.ts", "INACTIVO_MIN_DEFECTO", () => INACTIVO_MIN_DEFECTO),
  any("visitor_warning_ms", "packages/server/src/inactividad.ts", "AVISO_INACTIVO_MS", () => AVISO_INACTIVO_MS),
  any("world_empty_min", "packages/server/src/portero-proceso.ts", "VACIO_MIN_PORTERO", () => VACIO_MIN_PORTERO),
  any("world_empty_max_min", "packages/server/src/dormir.ts", "VACIO_MIN_MAX", () => VACIO_MIN_MAX),
  any("world_start_ms", "packages/server/src/portero-proceso.ts", "ARRANQUE_MS", () => ARRANQUE_MS),
  any("world_reply_ms", "packages/server/src/portero-proceso.ts", "RESPUESTA_MS", () => RESPUESTA_MS),
  any("qa_clip_max_mb", "packages/server/src/clips-qa.ts", "CLIP_QA_MAX_MB", () => CLIP_QA_MAX_MB),
  any("qa_clips_total_mb", "packages/server/src/clips-qa.ts", "CLIPS_QA_TOTAL_MB", () => CLIPS_QA_TOTAL_MB),
  any("qa_voz_trozo_max_mb", "packages/server/src/voz-qa.ts", "VOZ_QA_MAX_MB", () => VOZ_QA_MAX_MB),
  any("qa_voz_total_mb", "packages/server/src/voz-qa.ts", "VOZ_QA_TOTAL_MB", () => VOZ_QA_TOTAL_MB),
  any("xr_viewport_scale_min", "packages/render/src/regulador-xr.ts", "XR_ESCALA_SUELO", () => XR_ESCALA_SUELO),
  any("feature_http_body_max", SERVER, "MAX_BODY", () => MAX_BODY),
  // adventure apps
  any("app_json_max_kb", APPS, "APP_JSON_MAX", () => APP_JSON_MAX / 1024),
  any("app_main_max_kb", APPS, "APP_MAIN_MAX", () => APP_MAIN_MAX / 1024),
  any("app_files_max", APPS, "APP_ACTIVOS_MAX", () => APP_ACTIVOS_MAX),
  any("app_assets_max_mb", APPS, "APP_ACTIVOS_MB", () => APP_ACTIVOS_MB),
  any("app_properties_max", APPS, "APP_PROPIEDADES_MAX", () => APP_PROPIEDADES_MAX),
  any("app_events_max", APPS, "APP_EVENTOS_MAX", () => APP_EVENTOS_MAX),
  any("apps_per_world_max", APPS, "APPS_MAX", () => APPS_MAX),
  any("app_script_cpu_ms", EJEC, "GUION_CPU_MS", () => GUION_CPU_MS),
  any("app_script_load_ms", EJEC, "GUION_CARGA_MS", () => GUION_CARGA_MS),
  any("app_script_heap_mb", EJEC, "GUION_MEMORIA_MB", () => GUION_MEMORIA_MB),
  any("app_script_buffers_mb", GUION, "GUION_BUFERES_MB", () => GUION_BUFERES_MB),
  any("app_script_log_per_s", GUION, "GUION_REGISTRO_S", () => GUION_REGISTRO_S),
  any("app_script_emit_per_s", GUION, "GUION_EMITIR_S", () => GUION_EMITIR_S),
  any("app_script_data_max_kb", GUION, "GUION_DATOS_MAX", () => GUION_DATOS_MAX / 1024),
  any("app_script_pause_max_s", GUION, "GUION_PAUSA_MAX_MS", () => GUION_PAUSA_MAX_MS / 1000),
  any("app_scripts_max", EJEC, "GUIONES_MAX", () => GUIONES_MAX),
  any("app_script_events_per_s", EJEC, "APP_SUCESOS_S", () => APP_SUCESOS_S),
  any("app_script_verbs_per_s", EJEC, "APP_VERBOS_S", () => APP_VERBOS_S),
  any("app_script_chain_max", "packages/feature/src/enlace-apps.ts", "SALTOS_APP_MAX", () => SALTOS_APP_MAX),
  // voice, chat, features
  any("voz_radio_m", VOZ, "VOZ_RADIO_M", () => VOZ_RADIO_M),
  any("voz_tope", VOZ, "VOZ_TOPE", () => VOZ_TOPE),
  any("chat_text_max", "features/chat/feature.ts", "TEXTO_MAX", () => CHAT_TEXTO_MAX),
  any("names_reach", "features/chat/feature.ts", "NOMBRES_M", () => NOMBRES_M),
  any("names_per_page_max", "features/chat/feature.ts", "NOMBRES_MAX", () => NOMBRES_MAX),
  any("space_objects_max", "features/espacios/feature.ts", "ESPACIO_OBJETOS_MAX", () => ESPACIO_OBJETOS_MAX),
  any("space_guests_max", "features/espacios/feature.ts", "ESPACIO_INVITADOS_MAX", () => ESPACIO_INVITADOS_MAX),
  any("asiento_sitios_max", "features/asiento/feature.ts", "SITIOS_MAX", () => SITIOS_MAX),
  any("trampolin_plataformas_max", "features/trampolin/feature.ts", "PLATAFORMAS_MAX", () => PLATAFORMAS_MAX),
  any("trampolin_altura_max_m", "features/trampolin/feature.ts", "ALTURA_MAX_M", () => ALTURA_MAX_M),
  any("trampolin_empuje_max_m_s", "features/trampolin/feature.ts", "EMPUJE_MAX_M_S", () => EMPUJE_MAX_M_S),
  any("capsulas_max", "features/capsulas/feature.ts", "CAPSULAS_MAX", () => CAPSULAS_MAX),
  any("aspecto_aspectos_max", "features/aspecto/feature.ts", "ASPECTOS_MAX", () => ASPECTOS_MAX),
  any("aspecto_armarios_max", "features/aspecto/feature.ts", "ARMARIOS_MAX", () => ARMARIOS_MAX),
  any("agua_zonas_max", "features/entorno/feature.ts", "AGUA_ZONAS_MAX", () => AGUA_ZONAS_MAX),
  any("aspecto_zonas_max", "features/aspecto/feature.ts", "ZONAS_MAX", () => ZONAS_MAX),
  any("counters_per_world_max", "features/contadores/feature.ts", "CONTADORES_MAX", () => CONTADORES_MAX),
  any("return_fade_ms", "features/suelo/feature.ts", "FUNDIDO_MS", () => FUNDIDO_MS),
  any("inventario_arma_portada", "features/inventario/reglas.ts", "armaPortada", () => LIM_INVENTARIO.armaPortada),
  any("inventario_reliquias_portadas", "features/inventario/reglas.ts", "reliquiasPortadas", () => LIM_INVENTARIO.reliquiasPortadas),
  any("inventario_bolsa_huecos", "features/inventario/reglas.ts", "BOLSA_HUECOS", () => BOLSA_HUECOS),
  any("inventario_reserva_max", "features/inventario/reglas.ts", "reserva", () => LIM_INVENTARIO.reserva),
  any("inventario_pila_max", "features/inventario/reglas.ts", "pila", () => LIM_INVENTARIO.pila),
  // quests
  any("quests_active_max", "features/misiones/maquina.ts", "ACTIVAS_MAX", () => ACTIVAS_MAX),
  any("quest_steps_max", "features/misiones/formato/comun.ts", "pasos", () => LIM_MISIONES.pasos),
  any("dialogue_options_max", "features/misiones/formato/comun.ts", "opciones", () => LIM_MISIONES.opciones),
  // avatars
  any("avatar_vrm_triangles_max", AVAT, "TRIANGULOS_MAX", () => TRIANGULOS_MAX),
  any("avatar_animate_within", AVAT, "ANIMAR_HASTA_M", () => ANIMAR_HASTA_M),
  any("vr_stick_speed_cap", "packages/render/src/vr-paso.ts", "VELOCIDAD_MAX", () => VELOCIDAD_MAX * 100),
  nivel("A", "vrm_avatars_cap", AVAT, "CUPO_VRM", () => CUPO_VRM.escritorio),
  nivel("B", "vrm_avatars_cap", AVAT, "CUPO_VRM", () => CUPO_VRM.visor),
  nivel("C", "vrm_avatars_cap", AVAT, "CUPO_VRM", () => CUPO_VRM.movil),
  nivel("D", "vrm_avatars_cap", AVAT, "CUPO_VRM", () => CUPO_VRM.movil),
  nivel("A", "vrm_avatars_max_m", AVAT, "VRM_HASTA_M", () => VRM_HASTA_M.escritorio),
  nivel("B", "vrm_avatars_max_m", AVAT, "VRM_HASTA_M", () => VRM_HASTA_M.visor),
  nivel("C", "vrm_avatars_max_m", AVAT, "VRM_HASTA_M", () => VRM_HASTA_M.movil),
  nivel("D", "vrm_avatars_max_m", AVAT, "VRM_HASTA_M", () => VRM_HASTA_M.movil),
  // render: per device tier
  ...(["A", "B", "C", "D"] as const).flatMap((n) => [
    nivel(n, "image_px_max", CALIDAD, "IMAGEN_PX", () => IMAGEN_PX[n]),
    nivel(n, "contact_shadows_max", "packages/render/src/contacto-politica.ts", "CONTACTO", () => CONTACTO[n].tope),
    nivel(n, "particles_per_emitter", CALIDAD, "TOPE_PARTICULAS", () => TOPE_PARTICULAS[n].emisor),
    nivel(n, "particles_total", CALIDAD, "TOPE_PARTICULAS", () => TOPE_PARTICULAS[n].total),
    nivel(n, "fire_lights", CALIDAD, "LUCES_FUEGO", () => LUCES_FUEGO[n]),
    nivel(n, "reactive_rings", "packages/render/src/reactivo.ts", "TOPE_ONDAS", () => TOPE_ONDAS[n]),
    nivel(n, "reactive_grass_footprints", "packages/render/src/naturaleza/estela-hierba.ts", "HUELLAS_HIERBA", () => HUELLAS_HIERBA[n]),
  ]),
  // render: the frame policy for a desktop (A) and a phone (C, D). B (a headset in XR) has no constant: the headset owns its refresh rate and image size.
  nivel("A", "target_fps", POWER, "createPower", () => politica(ESCRITORIO).fps),
  nivel("A", "idle_fps", POWER, "createPower", () => politica(ESCRITORIO).quieto),
  nivel("A", "pixel_ratio_max", POWER, "createPower", () => politica(ESCRITORIO).ratio),
  nivel("C", "target_fps", POWER, "createPower", () => politica(MOVIL).fps),
  nivel("C", "idle_fps", POWER, "createPower", () => politica(MOVIL).quieto),
  nivel("C", "pixel_ratio_max", POWER, "createPower", () => politica(MOVIL).ratio),
  nivel("D", "target_fps", POWER, "createPower", () => politica(MOVIL_VIEJO).fps),
  nivel("D", "idle_fps", POWER, "createPower", () => politica(MOVIL_VIEJO).quieto),
  nivel("D", "pixel_ratio_max", POWER, "createPower", () => politica(MOVIL_VIEJO).ratio),
  { axis: "any", scope: "all", key: "proposal_files_max", file: "packages/agent/src/proponer-mcp.ts", name: "PROPUESTA_FICHEROS_MAX", read: () => PROPUESTA_FICHEROS_MAX },
  { axis: "any", scope: "all", key: "proposal_file_max_bytes", file: "packages/agent/src/proponer-mcp.ts", name: "PROPUESTA_FICHERO_MAX", read: () => PROPUESTA_FICHERO_MAX },
  { axis: "any", scope: "all", key: "proposal_total_max_bytes", file: "packages/agent/src/proponer-mcp.ts", name: "PROPUESTA_TOTAL_MAX", read: () => PROPUESTA_TOTAL_MAX },
  // AC-M8B: budgets and engine constants that used to say «measured»
  ...(["A", "B", "C", "D"] as const).flatMap((n) => [
    nivel(n, "nature_draw_calls", "packages/render/src/naturaleza/niveles.ts", "PRESUPUESTO_NATURALEZA", () => PRESUPUESTO_NATURALEZA[n].llamadas),
    nivel(n, "nature_triangles", "packages/render/src/naturaleza/niveles.ts", "PRESUPUESTO_NATURALEZA", () => PRESUPUESTO_NATURALEZA[n].triangulos),
  ]),
  any("stroke_colors", "packages/net/src/ficheros.ts", "TRAZO", () => TRAZO.colores),
  any("bandwidth_per_person_k50", "tools/gates.mjs", "kbit <= 70", () => lit("tools/gates.mjs", /kbit <= (\d+)/)),
  any("tick_p99_plaza_1000", "tools/gates.mjs", "r.tickP99ms <= 25", () => lit("tools/gates.mjs", /r\.tickP99ms <= (\d+)/)),
  // the gate reads its cap from this very row: what is checked is that it still does
  any("first_load_br_bytes", "tools/tamano.mjs", "topeBr", () => topeBr()),
  any("void_floor_range_m", "features/suelo/feature.ts", "const Y", () => lit("features/suelo/feature.ts", /const Y = \{[^}]*max: (\d+)/)),
  any("return_request_rate", "features/suelo/feature.ts", "volver", () => lit("features/suelo/feature.ts", /volver:[\s\S]*?perSecond: ([\d.]+)/)),
  any("snapshot_buffer_max_bytes", INST, "SNAPSHOT_BUFFER_MAX", () => inst.SNAPSHOT_BUFFER_MAX),
  any("snapshot_stall_ms", INST, "SNAPSHOT_STALL_MS", () => inst.SNAPSHOT_STALL_MS),
  any("session_memory_people_max", INST, "RECUERDO_MAX", () => inst.RECUERDO_MAX),
  any("input_queue_max", INST, "MAX_QUEUE", () => inst.MAX_QUEUE),
  any("feature_ray_reach_default", "packages/feature/src/index.ts", "RAYO_MAX_M", () => feat.RAYO_MAX_M),
  any("collision_mesh_triangles_max", "packages/sim/src/colision-glb.ts", "TRIANGULOS_MAX_MALLA", () => TRIANGULOS_MAX_MALLA),
  any("collision_mesh_objects_max", "packages/sim/src/colision-glb.ts", "MALLA_OBJETOS_MAX", () => MALLA_OBJETOS_MAX),
  any("collision_mesh_total_triangles_max", "packages/sim/src/colision-glb.ts", "MALLA_TRIANGULOS_MAX", () => MALLA_TRIANGULOS_MAX),
  any("connection_frames_per_s", INST, "TRAMAS_CONEXION_S", () => inst.TRAMAS_CONEXION_S),
  any("connection_frames_burst", INST, "TRAMAS_CONEXION_RAFAGA", () => inst.TRAMAS_CONEXION_RAFAGA),
  any("baked_crowd_dwell_ms", "packages/render/src/multitud-politica.ts", "PERMANENCIA_MS", () => PERMANENCIA_MS),
  any("avatar_walk_speed_ms", SIM, "SPEED", () => sim.SPEED / FX_ONE),
  any("avatar_run_speed_ms", SIM, "RUN_SPEED", () => sim.RUN_SPEED / FX_ONE),
  any("avatar_fly_speed_ms", SIM, "FLY_FACTOR", () => sim.FLY_FACTOR * sim.SPEED / FX_ONE),
  any("puente_paquete_max_bytes", "test/puente-sin-node.test.ts", "242_000", () => lit("test/puente-sin-node.test.ts", /p\.bytes < ([\d_]+)/)),
  // AC-M8B: upload, stroke and shared-screen caps
  ...Object.keys(fich.TOPES_MB).map((k) => any(`upload_max_${k}`, "packages/net/src/ficheros.ts", "TOPES_MB", () => fich.TOPES_MB[k])),
  any("upload_total_max", "packages/net/src/ficheros.ts", "SUBIDAS_TOTAL_MB", () => fich.SUBIDAS_TOTAL_MB),
  any("upload_per_person_max", "packages/net/src/ficheros.ts", "SUBIDAS_POR_PERSONA_MB", () => fich.SUBIDAS_POR_PERSONA_MB),
  any("hole_image_px_max", "features/objetos/feature.ts", "HUECO_PX_MAX", () => objetos.HUECO_PX_MAX),
  any("stroke_file_bytes_max", "packages/net/src/ficheros.ts", "TRAZO", () => TRAZO.bytesMax),
  any("stroke_points_max", "packages/net/src/ficheros.ts", "TRAZO", () => TRAZO.puntosMax),
  any("stroke_width_max", "packages/net/src/ficheros.ts", "TRAZO", () => TRAZO.grosorMax),
  any("stroke_triangles_max", "features/objetos/feature.ts", "TRAZOS", () => objetos.TRAZOS.puntosMax * objetos.TRAZOS.triangulosPorPunto),
  any("stroke_world_triangles_max", "packages/render/src/trazo.ts", "TRAZOS_TRIANGULOS_MAX", () => TRAZOS_TRIANGULOS_MAX),
  any("stroke_world_triangles_server", "features/objetos/feature.ts", "TRAZOS", () => objetos.TRAZOS.triangulosMundo),
  any("strokes_per_builder", "features/objetos/feature.ts", "TRAZOS", () => objetos.TRAZOS.porConstructor),
  any("stroke_unplaced_minutes", "packages/server/src/subidas.ts", "TRAZO_SIN_COLOCAR_MIN", () => TRAZO_SIN_COLOCAR_MIN),
  any("pantalla_alcance_m", "packages/net/src/pantalla.ts", "PANTALLA_VER_M", () => panta.PANTALLA_VER_M),
  any("pantalla_ancho_max", "packages/net/src/pantalla.ts", "PANTALLA_LADO_MAX", () => panta.PANTALLA_LADO_MAX),
  any("pantalla_fps", "packages/net/src/pantalla.ts", "PANTALLA_FPS", () => panta.PANTALLA_FPS),
  any("pantalla_bytes_s", "packages/net/src/pantalla.ts", "PANTALLA_BYTES_S", () => panta.PANTALLA_BYTES_S),
  any("pantalla_sonido_bytes_s", "packages/net/src/pantalla.ts", "PANTALLA_SONIDO_BYTES_S", () => panta.PANTALLA_SONIDO_BYTES_S),
  any("pantalla_sonido_paquetes_s", "packages/net/src/pantalla.ts", "PANTALLA_SONIDO_PAQUETES_S", () => panta.PANTALLA_SONIDO_PAQUETES_S),
  // AC-M8B: the other caps and constants
  { axis: "transport", scope: "websocket", key: "max_payload_bytes", file: "packages/net/src/index.ts", name: "PASE_MAX", read: () => PASE_MAX },
  { axis: "transport", scope: "websocket", key: "frame_bytes_all_but_pase", file: "packages/net/src/index.ts", name: "WS_FRAME_MAX", read: () => WS_FRAME_MAX },
  { axis: "transport", scope: "websocket", key: "pase_message_max", file: "packages/net/src/index.ts", name: "PASE_MAX", read: () => PASE_MAX },
  any("sonido_efecto_max_bytes", "features/sonido/mundo.ts", "EFECTO_MAX_BYTES", () => EFECTO_MAX_BYTES),
  { axis: "transport", scope: "websocket", key: "identity_request_max", file: "packages/net/src/index.ts", name: "IDENTIDAD_MAX", read: () => IDENTIDAD_MAX + 1 },
  { axis: "transport", scope: "websocket", key: "report_max", file: "packages/net/src/index.ts", name: "REPORT_MAX", read: () => REPORT_MAX },
  { axis: "transport", scope: "websocket", key: "voice_frame_max", file: "packages/net/src/voz.ts", name: "VOZ_TRAMA_MAX", read: () => VOZ_TRAMA_MAX + 4 },
  any("blocks_per_person", "packages/server/src/roles-mundo.ts", "BLOQUEOS_MAX", () => BLOQUEOS_MAX),
  any("feature_intent_rate_default", "packages/feature/src/index.ts", "DEFAULT_RATE", () => feat.DEFAULT_RATE.perSecond),
  any("feature_intents_waiting_per_player", "packages/feature/src/index.ts", "QUEUE_PER_PLAYER", () => feat.QUEUE_PER_PLAYER),
  any("feature_event_reach_default", "packages/feature/src/index.ts", "NEAR_RADIUS_M", () => feat.NEAR_RADIUS_M),
  any("feature_text_field_max", "packages/feature/src/index.ts", "maxBytes between 1 and 512", () => lit("packages/feature/src/index.ts", /maxBytes between 1 and (\d+)/)),
  any("feature_store_value_max", "packages/feature/src/index.ts", "STORE_VALUE_MAX", () => feat.STORE_VALUE_MAX),
  any("feature_store_keys_max", "packages/feature/src/index.ts", "STORE_KEYS_MAX", () => feat.STORE_KEYS_MAX),
  any("feature_thing_reach_default", "packages/feature/src/index.ts", "STATE_RADIUS_M", () => feat.STATE_RADIUS_M),
  any("feature_thing_refresh", "packages/feature/src/index.ts", "STATE_REFRESH_TICKS", () => feat.STATE_REFRESH_TICKS / TICK_HZ),
  any("chat_near_reach", "features/chat/feature.ts", "CERCA_M", () => chat.CERCA_M),
  any("chat_near_rate", "features/chat/feature.ts", "RITMO_CERCA", () => chat.RITMO_CERCA.perSecond),
  any("chat_near_cap_per_listener", "features/chat/feature.ts", "CERCA_TOPE", () => chat.CERCA_TOPE),
  any("chat_zone_rate_person", "features/chat/feature.ts", "RITMO_ZONA", () => chat.RITMO_ZONA.perSecond),
  any("chat_zone_rate_all", "features/chat/feature.ts", "RITMO_ZONA_TODOS", () => chat.RITMO_ZONA_TODOS.perSecond),
  any("chat_zone_history", "features/chat/feature.ts", "HISTORIAL_MAX", () => chat.HISTORIAL_MAX),
  any("objects_per_zone_max", "features/objetos/feature.ts", "OBJETOS_MAX", () => objetos.OBJETOS_MAX),
  any("graboso_clip_max", "packages/client/src/graboso.ts", "TOPE_S", () => TOPE_S.max),
  any("graboso_clip_min", "packages/client/src/graboso.ts", "TOPE_S", () => TOPE_S.min),
  any("guest_token_days", "packages/instance/src/identidad.ts", "TOKEN_DAYS", () => TOKEN_DAYS),
  any("settings_per_feature_max", "packages/feature/src/ajustes.ts", "AJUSTES_POR_FUNCION_MAX", () => AJUSTES_POR_FUNCION_MAX),
  any("settings_saved_per_key_max", "packages/client/src/ajustes.ts", "GUARDADOS_MAX", () => GUARDADOS_MAX),
  any("ver_min_ms", "packages/agent/src/ver-mcp.ts", "VER_MIN_MS", () => VER_MIN_MS),
  any("ver_png_max_bytes", "packages/agent/src/ver-mcp.ts", "VER_PNG_MAX_BYTES", () => VER_PNG_MAX_BYTES),
  any("counter_publish_rate", "features/contadores/feature.ts", "PUBLICA_CADA_TICKS", () => TICK_HZ / PUBLICA_CADA_TICKS),
  any("countdown_seconds_max", "features/contadores/feature.ts", "SEGUNDOS_MAX", () => SEGUNDOS_MAX),
  any("counter_teams_per_counter_max", "features/contadores/feature.ts", "EQUIPOS_MAX", () => EQUIPOS_MAX),
  any("npc_talk_reach_default", "features/misiones/formato/pnj.ts", "radio", () => lit("features/misiones/formato/pnj.ts", /radio: numero\(o\.radio, "radio", 1, 8, is, (\d+)\), dialogo/)),
];

test("limits-code: the table covers at least 20 rows and every key it names exists in limits.json", () => {
  assert.ok(TABLA.length >= 20, `only ${TABLA.length} rows covered`);
  const vistos = new Set<string>();
  for (const c of TABLA) {
    const id = `${c.axis}/${c.scope}/${c.key}`;
    assert.ok(row(c.axis, c.scope, c.key), `${id}: no such row in limits.json (renamed? update test/limites-codigo.test.ts)`);
    assert.ok(!vistos.has(id), `${id}: covered twice`);
    vistos.add(id);
  }
});

test("limits-code: every covered row has the value of the constant it names", () => {
  for (const c of TABLA) {
    const e = row(c.axis, c.scope, c.key)!;
    assert.deepEqual(e.value, c.read(), `limits.json ${c.axis}/${c.scope}/${c.key} = ${JSON.stringify(e.value)} but ${c.file} ${c.name} gives ${JSON.stringify(c.read())}: change the code and the row together`);
  }
});

test("limits-code: the constant named in the table is still in its file", () => {
  for (const c of TABLA) {
    assert.ok(existsSync(c.file), `${c.key}: ${c.file} does not exist`);
    assert.ok(readFileSync(c.file, "utf8").includes(c.name), `${c.key}: ${c.file} no longer mentions ${c.name}`);
  }
});

test("limits-code: a row the code proves is never `estimated`, and a `config` row always is proven here", () => {
  const cubiertas = new Set(TABLA.map((c) => `${c.axis}/${c.scope}/${c.key}`));
  for (const c of TABLA) {
    const e = row(c.axis, c.scope, c.key)!;
    assert.notEqual(e.state, "estimated", `${c.axis}/${c.scope}/${c.key}: its value is the constant ${c.name} (checked above), so its state is config (or measured when a test also measures it)`);
    if (e.state === "config") assert.ok(typeof e.source === "string" && e.source.split(" ")[0] === c.file, `${c.key}: a config row's source must start with ${c.file} (got ${e.source})`);
  }
  for (const e of lim.limits) if (e.state === "config") assert.ok(cubiertas.has(`${e.axis}/${e.scope}/${e.key}`), `${e.axis}/${e.scope}/${e.key} says config but no constant is compared with it in test/limites-codigo.test.ts`);
});

test("limits-code: one snapshot cadence for the server and for the bench that measures it", () => {
  assert.equal(BENCH_SNAPSHOT_EVERY, SNAPSHOT_EVERY);
});

test("limits-code: the file's own invariants (measured → a test on disk; config → a path on disk; the header names the three states)", () => {
  const raw = JSON.parse(readFileSync("limits.json", "utf8"));
  assert.equal(raw.schema, "numinia-engine/limits@1");
  assert.equal(typeof raw.version, "number");
  assert.match(raw.how_to_read, /`config`/);
  for (const e of lim.limits) {
    const id = `${e.axis}/${e.scope}/${e.key}`;
    if (e.state === "measured") assert.ok(typeof e.test === "string" && existsSync(e.test), `${id}: measured needs an existing \`test\` (got ${e.test})`);
    else if (e.state === "config") assert.ok(typeof e.source === "string" && existsSync(e.source.split(" ")[0]), `${id}: config needs a source starting with an existing path (got ${e.source})`);
    else assert.ok(e.state === "estimated" && typeof e.source === "string" && e.source.length > 0, `${id}: estimated needs a source`);
  }
});
