// qa-guion: GET /qa/pruebas, the tests the page's QA card walks a tester through (MOTOR_QA=1 only; otherwise the route does not exist).
// The engine brings no test: they are the steps of the world's own test adventures (qa-lista.ts), read again at every ask so an edited
// adventure shows without a restart. `?idioma=en` asks for the world's own translation (a language it does not have: its own words).
// Nothing about a person is in it, so it asks for no credential and any page may read it, like /status.
// Layers: server only.
import type { IncomingMessage, ServerResponse } from "node:http";
import { IDIOMAS } from "../../feature/src/idioma.ts";
import { pruebasGuiadas } from "./qa-lista.ts";

export type OpcionesGuionQA = {
  qa: boolean; // the server allows QA mode (MOTOR_QA=1)
  lector: (carpeta: string, para?: string) => { fichero: string; texto: string }[];
};

export class GuionQA {
  private readonly o: OpcionesGuionQA;
  constructor(o: OpcionesGuionQA) { this.o = o; }

  /** Returns false when the route is not ours (the dispatcher goes on); true once it answers. */
  atender(method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean {
    if (path !== "/qa/pruebas" || method !== "GET" || !this.o.qa) return false;
    const url = req.url ?? "", pedido = new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("idioma");
    const para = (IDIOMAS as readonly string[]).find((i) => i === pedido);
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" });
    res.end(JSON.stringify({ pruebas: pruebasGuiadas((c) => this.o.lector(c, para)) }));
    return true;
  }
}
