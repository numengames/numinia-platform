// One temporary live source per connection. Nothing enters the world sheet, store or shared state.
import type { ServerApi } from "../../packages/feature/src/index.ts";
import type { outcomes } from "./feature.ts";
import { TICK_HZ as SECOND } from "../../packages/core/src/index.ts";

type Outcome = typeof outcomes[number];
type Request = { applicant: number; identity: string; screen: string; ticket: number; until: number; allowed: boolean };

export function liveRequests(api: ServerApi, restricted: () => boolean) {
  const relay = api.liveScreen;
  const requests = new Map<number, Request>(), next = new Map<number, number>();
  let serial = 0;
  const moderator = (e: number) => relay?.human(e) && (api.puede(e, "dirigir") || api.puede(e, "mandar"));
  const current = (r: Request) => relay?.human(r.applicant) && api.who(r.applicant)?.id === r.identity &&
    api.estadoDe("objetos").get(r.screen)?.tipo === "video" && restricted();
  const valid = (r: Request) => current(r) && !moderator(r.applicant) && (r.allowed ||
    (api.tick() < r.until && relay?.available(r.applicant, r.screen)));
  function tell(to: number, { applicant, screen, ticket }: Pick<Request, "applicant" | "screen" | "ticket">, outcome: Outcome) {
    api.emit("liveAccess", { applicant, screen, ticket, moderation: to !== applicant, outcome }, { to });
  }
  function notify(r: Request, outcome: Outcome) {
    tell(r.applicant, r, outcome);
    for (const e of api.players()) if (e !== r.applicant && moderator(e)) tell(e, r, outcome);
  }
  function end(r: Request, outcome: Outcome = r.allowed ? "revoked" : "cancelled") {
    requests.delete(r.applicant);
    if (r.allowed) relay?.revoke(r.applicant, r.screen);
    notify(r, outcome);
  }
  function review() {
    let staffed: boolean | undefined;
    for (const r of requests.values()) {
      if (!valid(r)) end(r);
      else if (!r.allowed && !(staffed ??= api.players().some(moderator))) end(r, "absent");
    }
  }
  relay?.bind((e, key) => {
    const r = requests.get(e);
    return !!r?.allowed && r.screen === key && !!current(r);
  }, key => { for (const r of requests.values()) if (r.screen === key) end(r); });

  api.on("requestLive", (e, m) => {
    const screen = String(m.screen), old = requests.get(e);
    if (m.cancel) {
      if (old && !old.allowed && old.screen === screen) end(old);
      return;
    }
    const reject = (reason: Outcome) => tell(e, { applicant: e, screen, ticket: 0 }, reason);
    if (old) return tell(e, old, old.allowed ? "allowed" : "pending");
    if (api.tick() < (next.get(e) ?? 0)) return reject("slow");
    next.set(e, api.tick() + 30 * SECOND);
    const who = api.who(e);
    if (!who || !relay?.human(e) || moderator(e) || !restricted() || !relay.available(e, screen) || requests.size >= 64) return reject("unavailable");
    if (!api.players().some(moderator)) return reject("absent");
    const r = { applicant: e, screen, ticket: ++serial, identity: who.id, until: api.tick() + 60 * SECOND, allowed: false };
    requests.set(e, r);
    notify(r, "pending");
  });
  api.on("decideLive", (e, m) => {
    if (!moderator(e)) return;
    const r = [...requests.values()].find(x => x.ticket === m.ticket);
    if (!r || r.applicant === e || api.who(e)?.id === r.identity) return;
    if (!valid(r)) return end(r);
    if (r.allowed) {
      if (m.action === "revoke") end(r);
    } else if (m.action === "deny") end(r, "denied");
    else if (m.action === "allow") { r.allowed = true; notify(r, "allowed"); }
  });
  api.onLeave(e => {
    next.delete(e);
    const r = requests.get(e);
    if (r) end(r);
  });
  function refresh(e: number, roleChange = false) {
    review();
    if (!moderator(e)) {
      if (roleChange) api.emit("liveAccess", { applicant: 0, screen: "", ticket: 0, moderation: true, outcome: "cancelled" }, { to: e });
      return;
    }
    for (const r of requests.values()) if (e !== r.applicant) tell(e, r, r.allowed ? "allowed" : "pending");
  }
  api.onIdentify(e => refresh(e));
  api.listen("roles", "cambio", m => { refresh(Number(m.quien), true); return true; });
  api.onTick(t => { if (requests.size && t % SECOND === 0) review(); });
  return review;
}
