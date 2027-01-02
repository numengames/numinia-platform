// espacios: the refusals a person reads, in Spanish (omitted language) and English (the fallback for any other).
// The language is the WORLD's (`idioma` of its ficha.json). `{x}` is filled from `vars` in one pass. Pure; never throws.
import { NO_PUEDE } from "../interruptor.ts";
const TEXTOS = {
  no_puede: { es: NO_PUEDE, en: "Switching a piece of the world on or off is up to whoever directs here (the «manage rituals» permission, or the Director's staff) or whoever rules the world." },
  no_dirige: { es: "Dar o quitar un espacio es cosa de quien dirige aquí (permiso «Gestionar rituales», o el báculo del Director) o de quien manda en el mundo.", en: "Giving or taking a space is up to whoever directs here (the «manage rituals» permission, or the Director's staff) or whoever rules the world." },
  apagado: { es: "Los espacios están apagados en este mundo (quien dirige los enciende en Funcionalidades).", en: "Spaces are switched off in this world (whoever directs switches them on in Features)." },
  ya_encendidos: { es: "Los espacios ya están encendidos.", en: "Spaces are already on." },
  ya_apagados: { es: "Los espacios ya están apagados.", en: "Spaces are already off." },
  ninguno_vale: { es: "espacios.json lista espacios pero ninguno vale: arréglalos a mano (el motivo de cada uno está en el registro del servidor) antes de encender.", en: "espacios.json lists spaces but none is valid: fix them by hand (the server log says why) before switching on." },
  no_hay: { es: "No hay ningún espacio «{id}». {resto}", en: "There is no space «{id}». {resto}" },
  los_hay: { es: "Los de este mundo: {ids}.", en: "This world has: {ids}." },
  sin_espacios: { es: "Este mundo no tiene espacios.", en: "This world has no spaces." },
  sin_dueno: { es: "{id} no tiene dueño todavía: lo asigna quien dirige el mundo.", en: "{id} has no owner yet: whoever directs the world assigns it." },
  no_es_tuyo: { es: "{id} no es tuyo: solo su dueño puede hacerlo.", en: "{id} is not yours: only its owner can do that." },
  no_conectada: { es: "Esa persona no está conectada o aún no se ha identificado: no se le puede dar un espacio.", en: "That person is not connected or has not identified yet: they cannot be given a space." },
  ya_tiene_dueno: { es: "{id} ya tiene dueño. Libéralo primero si quieres darlo a otra persona.", en: "{id} already has an owner. Free it first to give it to someone else." },
  ya_tiene_espacio: { es: "Esa persona ya tiene un espacio ({id}): solo uno por persona.", en: "That person already has a space ({id}): only one per person." },
  ya_libre: { es: "{id} ya está libre.", en: "{id} is already free." },
  pide_nombre: { es: "Escribe un nombre para el espacio (hasta 40 caracteres).", en: "Write a name for the space (up to 40 characters)." },
  invitar_no_conectada: { es: "Esa persona no está conectada o aún no se ha identificado: espera a que esté y vuelve a invitarla.", en: "That person is not connected or has not identified yet: wait for them and invite them again." },
  eres_el_dueno: { es: "Ya eres el dueño: no hace falta invitarte.", en: "You are already the owner: no need to invite yourself." },
  ya_invitada: { es: "{nombre} ya está invitada.", en: "{nombre} is already invited." },
  lista_llena: { es: "La lista está llena: {max} invitados. Quita a alguien primero.", en: "The list is full: {max} guests. Remove someone first." },
  no_invitado: { es: "No hay ningún invitado llamado «{nombre}». Pide «mirar» para ver la lista.", en: "There is no guest called «{nombre}». Use «mirar» to see the list." },
  privado: { es: "{id} es un espacio privado. Pide a su dueño que te invite.", en: "{id} is a private space. Ask its owner to invite you." },
  sin_sitio: { es: "No he encontrado un sitio libre dentro del espacio ahora mismo. Prueba otra vez en un momento.", en: "I found no free spot inside the space right now. Try again in a moment." },
  colocar_dentro: { es: "Para colocar cosas tienes que estar dentro de tu espacio. Usa la orden entrar.", en: "To place things you must be inside your space. Use the order «entrar»." },
  mirar_privado: { es: "{id} es privado: solo su dueño lo puede mirar por dentro.", en: "{id} is private: only its owner can look inside." },
  escribe_espacio: { es: "Escribe /espacio y el nombre del espacio: {ids}.", en: "Write /espacio and the name of the space: {ids}." },
  ninguno_aqui: { es: "este mundo no tiene espacios", en: "this world has no spaces" },
  escribe_invitar: { es: "Escribe /espacio {id} invitar y el nombre de la persona.", en: "Write /espacio {id} invitar and the person's name." },
  varias: { es: "Hay varias personas con ese nombre: usa la orden invitar con su entidad.", en: "Several people have that name: use the order «invitar» with their entity." },
  nadie_llamado: { es: "No encuentro a nadie conectado que se llame «{nombre}».", en: "I find nobody connected called «{nombre}»." },
  ordenes: { es: "Órdenes de /espacio: entrar, mirar, nombre <texto>, invitar <persona>, quitar <nombre>. Para asignar o colocar usa las órdenes del espacio.", en: "/espacio orders: entrar, mirar, nombre <text>, invitar <person>, quitar <name>. To assign or place use the space's own orders." },
} as const;
export function textoEspacios(idioma: string | undefined, clave: keyof typeof TEXTOS, vars: Readonly<Record<string, string | number>> = {}): string {
  const t = TEXTOS[clave][idioma === undefined || idioma === "es" ? "es" : "en"];
  return t.replace(/\{(\w+)\}/g, (marca, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : marca));
}
