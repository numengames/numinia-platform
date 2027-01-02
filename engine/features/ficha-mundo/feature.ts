// ficha-mundo — declaration (H7, decision R-1: every setting of a world is something its owner sets without touching code). The world's
// settings — title, picture, everyone's default avatar and how many people fit — live in the world's folder as
// `aventura/ficha.json` (ficha@1, file over app). The owner changes them from the settings panel (apps/plaza/ficha-mundo.ts); the SERVER
// checks who (`mandar`: the administrator or an owner), validates with the same rules the file has at start, writes ONLY those keys and tells
// every page, so the title in the tab changes at once for everybody and the limit is enforced at the door (close code 4004 «lleno n/aforo»).
// Nothing here touches the simulation or the fingerprint; a world nobody edits behaves exactly as before.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** The state's only key. */
export const AJUSTES = "ajustes";
const screen = { kind: "text", maxBytes: 32 } as const;
const ticket = { kind: "int", min: 0, max: 2147483647 } as const;
export const outcomes = ["pending", "allowed", "denied", "revoked", "cancelled", "slow", "unavailable", "absent"] as const;

export const fichaMundo = defineFeature({
  id: "ficha-mundo",
  entrada: { via: "construir", donde: "Environment › World settings" },
  encendido: "fija", encendidoMotivo: "the world's own settings: its owner must always reach them",
  version: 2,
  level: "base",
  describe: "Los ajustes del mundo: título, imagen, avatar por defecto y límite de personas. Se guardan en aventura/ficha.json; los cambia quien manda en el mundo y llegan a todos al momento.",
  state: {
    describe: "Una entrada, «ajustes»: nombre (1-60 caracteres), portada («<sha256>.png|jpg|webp» de una imagen que está en el servidor, o vacío), avatar (id de un avatar de la casa que llevan todos, o vacío; se aplica a quien entra después), aforo (personas a la vez, 1-1000; 0 = sin límite propio, el del motor), capacidad (lo más que admite este motor), compartir (quién puede mostrar cosas en las pantallas del mundo: «moderadores», quien dirige o manda, o «todos») y guardado (false = el mundo no tiene carpeta donde escribir: el cambio dura hasta reiniciar) y viaje (carga: «salto|portal,#c1,#c2,frase»; vacío = la de la casa).",
    fields: {
      nombre: { kind: "text", maxBytes: 240, default: "" },
      portada: { kind: "text", maxBytes: 80, default: "" },
      avatar: { kind: "text", maxBytes: 40, default: "" },
      aforo: { kind: "int", min: 0, max: 1000, default: 0 },
      capacidad: { kind: "int", min: 1, max: 100000, default: 1000 },
      guardado: { kind: "bool", default: true },
      viaje: { kind: "text", maxBytes: 200, default: "" },
      compartir: { kind: "text", maxBytes: 16, default: "moderadores" },
    },
  },
  intents: {
    requestLive: {
      reserved: { why: "only people may request live sharing" },
      describe: "Pedir o cancelar permiso para un directo en una pantalla cercana durante esta sesión. Solo personas.", spoken: "pedir o cancelar permiso para compartir",
      fields: explica({ screen, cancel: { kind: "bool" } }, { screen: "clave de la pantalla de vídeo", cancel: "retirar la petición pendiente" }),
      rate: { perSecond: 1, burst: 4 },
    },
    decideLive: {
      reserved: { why: "only human moderators may decide live sharing requests" },
      describe: "Aceptar, denegar o revocar una solicitud de directo. Solo moderación humana.", spoken: "decidir un permiso de directo",
      fields: explica({ ticket, action: { kind: "enum", values: ["allow", "deny", "revoke"] } }, { ticket: "número de solicitud", action: "aceptar, denegar o revocar" }),
      rate: { perSecond: 2, burst: 5 },
    },
    ajustar: {
      wholeEntry: { key: "ajustes", fixed: { viaje: "-" } },
      describe: "Poner los ajustes del mundo (todos a la vez, como los muestra el panel): nombre obligatorio; portada y avatar vacíos = sin valor; aforo 0 = sin límite propio; viaje igual («-» = no tocarla); compartir vacío = como esté. Solo quien manda en el mundo; el servidor los valida, escribe aventura/ficha.json y avisa a todas las páginas. Con el mundo ya lleno, nadie se echa: el siguiente que llegue lee el aviso.",
      spoken: "cambiar los ajustes del mundo",
      fields: explica({
        nombre: { kind: "text", maxBytes: 240, default: "" },
        portada: { kind: "text", maxBytes: 80, default: "" }, avatar: { kind: "text", maxBytes: 40, default: "" },
        aforo: { kind: "int", min: 0, max: 1000, default: 0 },
        viaje: { kind: "text", maxBytes: 200, default: "-" },
        compartir: { kind: "text", maxBytes: 16, default: "" },
      }, { nombre: "título del mundo, 1-60 caracteres", portada: "imagen «<sha256>.png|jpg|webp» del servidor; vacío = sin ella", avatar: "id de avatar de la casa para todos; vacío = sin él", aforo: "personas a la vez; 0 = sin límite propio", viaje: "pantalla de carga «salto|portal,#c1,#c2,frase»; «-» = no tocar", compartir: "quién comparte en las pantallas: «moderadores» o «todos»; vacío = como esté" }),
      rate: { perSecond: 1, burst: 3 },
    },
    compartir: {
      describe: "Elegir quién puede mostrar cosas en las pantallas del mundo (compartir la pantalla, ficheros y enlaces en un monitor): «moderadores» (quien dirige o manda) o «todos». No toca los demás ajustes. Solo quien manda en el mundo.",
      spoken: "elegir quién comparte en las pantallas",
      fields: explica({ quien: { kind: "enum", values: ["moderadores", "todos"] } }, { quien: "quién puede mostrar cosas en las pantallas: «moderadores» o «todos»" }),
      rate: { perSecond: 1, burst: 3 },
    },
  },
  events: {
    liveAccess: {
      describe: "Estado privado de una petición de directo para la persona y moderación.", announce: "silent",
      fields: { screen, ticket, applicant: ticket, moderation: { kind: "bool" }, outcome: { kind: "enum", values: [...outcomes] } },
    },
    permiso: { describe: "Si puedes cambiar los ajustes del mundo (ajustar) y si puedes mostrar cosas en sus pantallas (compartir). Llega al entrar, al identificarte y cuando cambian tus roles o el ajuste.", fields: { ajustar: { kind: "bool" }, compartir: { kind: "bool" } }, announce: "silent" },
    cambiado: { describe: "Los ajustes del mundo han cambiado.", fields: { nombre: { kind: "text", maxBytes: 240 } }, announce: { text: "Ajustes del mundo guardados: {nombre}", sound: "suave", importance: 0 } },
    rechazado: { describe: "Tu cambio de los ajustes del mundo no se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
  },
});
