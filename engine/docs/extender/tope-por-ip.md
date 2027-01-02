# Connection cap per network address (O4a)

One machine opening hundreds of sockets can fill a world (its `aforo`) or starve the tick. The server counts the
connections each network address holds and closes the ones past the cap. Nothing in the simulation, the wire format or the
fingerprint changes: the door decides before the connection becomes a player.

## Switch

| Variable | Meaning | Default |
|---|---|---|
| `MOTOR_MAX_CONN_IP=<n>` | Most connections one address may hold at once. `0` = no cap. Not a whole number from 0 to 10000: the server does not start and says what to write. | `20` |
| `MOTOR_PROXY_CONFIABLE=si` | Every connection comes through the operator's own reverse proxy: the address is the LAST entry of `X-Forwarded-For`. | off |

The default is published in `limits.json` (`connections_per_ip`, state `config`) and in `docs/FICHA-TECNICA.md`.
20 is a choice (a classroom, a café or a VR meetup behind one NAT fits), not a measurement.

## Which address counts

- A socket from outside: its own address.
- A socket from this machine WITH an `X-Forwarded-For` header (a proxy such as the fleet's Caddy): the last entry, the
  one the proxy wrote itself. The first entries are whatever the client claimed and are never believed.
- A socket from elsewhere with that header: the header is ignored (nobody chooses their own address), unless
  `MOTOR_PROXY_CONFIABLE=si`.
- The first time such a header is ignored the log says so once (`[proxy] …`), never with the address.
- A local socket with no forwarded address (development, `tools/swarm.sh`, QA, bots and the MCP bridge on this machine):
  never capped.
- IPv6 counts by its first 64 bits; IPv4-mapped IPv6 counts as IPv4.

## What a refused client sees

The socket closes with code **4006** (`CIERRE_TOPE_IP`, `packages/net`) and the reason
`too many connections from your address (max N): close other tabs or devices, or raise MOTOR_MAX_CONN_IP`.
The plaza shows the same in its language (the `mundo-lleno` alert). `/metrics` counts `conexiones.rechazadasIp` and
`/metrics.prom` has `numinia_connections_total{result="rejected_ip"}`. A refused connection is never counted as accepted.

## Code

`packages/server/src/tope-ip.ts` (pure: `leerTopeIp`, `claveIp`, `ipDeConexion`, `crearTopeIp`, `motivoTopeIp`),
wired in `server.ts` where the full-world check is. Tests: `test/tope-ip.test.ts`.

## Not in this slice

A signed ticket to enter an instance, a cap on messages per second per connection beyond what the transport already
has, and export / delete of one's own data (the rest of O4).

## Wrong administration codes (A05-M9)

The brake on wrong codes is one for the three doors (`/mundo`, `/apps`, `/dueño`): 3 in 10 minutes between them. It counts per address, as above (`packages/server/src/freno.ts`).
One difference: local sockets with no forwarded address are not exempt, they share one count.
Behind an undeclared proxy (one that is not on this machine, or that sends no `X-Forwarded-For`) everyone shares one count: a stranger's 3 wrong
codes make everybody wait up to 10 minutes to use `/dueño` (owners already recognised keep their powers). Before A05-M9 `/dueño` counted per
connection, and each door had its own count, so this is stricter than it was. The fix is to have the proxy send the header and, if it is on another
machine or container, to set `MOTOR_PROXY_CONFIABLE=si`.
The server does not guess that a proxy is there: a machine on the same network that forges the header looks exactly like one, and would
get unlimited tries by reconnecting. Test: `/dueño behind a proxy` in `test/roles.test.ts`.
At most 4096 addresses are remembered, in memory only; a braked one is never dropped early. There is no world-wide cap on purpose: a stranger could fill it.

## Coming back without an identity (A05-M4)

A guest identity is free, so a ban or a quota tied to it alone was dropped by clearing the browser. `packages/server/src/origen.ts` remembers,
per address and in memory only:

- **Sanctions**: `/vetar`, `/echar` and `/silenciar` also reach the identities BORN at that person's address in the next 60 minutes
  (`HERENCIA_MIN`; less when the sanction is shorter). A token that was already valid is untouched, so a class or a home keeps coming in, and so
  is anybody with a pass. `/perdonar <name>` and `/hablar <name>` lift it for the heirs too. The window counts from the order, not from the last
  attempt: a banned person cannot keep a shared network shut by insisting.
- **New identities**: 60 per minute (`IDENTIDADES_IP_MIN`), or `MOTOR_MAX_CONN_IP` when that is higher; `0` there removes both caps.
- **Uploads**: 256 MB in 24 hours (`SUBIDAS_IP_MB`) among guests without a role or a pass.

The key is an HMAC of the address with a secret made at start: neither goes to disk, the log or `/metrics`, and a restart forgets it all (the ban
on the identity itself stays). A local socket with no forwarded address has no key and no limit.

What it does not stop: changing network, waiting for the window, or a second identity made BEFORE the sanction. Behind an undeclared proxy everybody
shares one address, so one ban would keep every newcomer out for an hour: declare it (`MOTOR_PROXY_CONFIABLE=si`). Tests: `test/origen.test.ts`.
