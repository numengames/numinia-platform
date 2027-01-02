// Apart from ficha.ts so the HUD card and the VR menu do not pull the whole sheet «Tú» into the first load.

/** The ladder of states a person goes through (canon: hoja-de-personaje). The client shows it only when the server tells it. */
export const ESCALERA = ["Desestabilizado", "Confundido", "Colapsado", "Aletargado"] as const; // i18n-ok: the state ids the server speaks; shown through estadoVisible()
