# Security Policy

## Commitments

- **Fail closed.** Missing configuration crashes at boot naming the
  variable; no auth path degrades to unverified trust.
- **No PII in telemetry.** Wallet addresses are never analytics props;
  referrers are reduced to hosts; undeclared props are rejected at runtime.
- **No secrets in git.** A secret scanner runs on every commit and `.env*`
  is ignored. If one lands: rotate first, then rewrite history before any
  push.
- **Validated boundaries.** External data (env, data-repo JSON, request
  bodies) passes Zod validation; URL classification parses hostnames.
- **Supply chain.** `npm ci` only; strong copyleft and the ConsenSys
  MetaMask SDK blocked from `dist/` by the licence gate; actions pinned.

## Content-Security-Policy

The site's Content-Security-Policy (`apps/store/public/_headers` for static
pages, `apps/store/src/middleware.ts` for the pages the Worker answers) allows
no inline script by blanket, and no inline style except on the two kinds of page
named under «Known limitations».

Inline **scripts** (MIS-269): `script-src` is `'self'` plus the SHA-256 of each
inline script the site ships. The build (`scripts/csp-script-hashes.mjs`) reads
those scripts from the final output, writes the list into `_headers` and into
`/csp-script-hashes.json`, and the Worker reads that file for the pages it
renders itself. The list comes from the build, never from a response, so a
script injected into a page is not on it.

Inline **styles**: `style-src` is `'self'` plus the SHA-256 of each inline
`<style>` block. No built page carries a `style=""` attribute, because a hash
cannot cover one: values that depend on data travel as `data-style` JSON and are
applied with `style.setProperty` (`src/scripts/data-style.ts`), and markup the
site only relays has its `style` attributes rewritten the same way
(`src/lib/style-data.ts`). The same build step fails when a built page still
holds a style attribute.

If the Worker cannot read `/csp-script-hashes.json` it falls back to
`'unsafe-inline'` for both directives and logs `csp-script-hashes-unavailable`;
a build that cannot seal the list fails instead of deploying.

What backs the policy up, and is checked by
`features/security-walls.feature`: `connect-src` is `'self' blob:` on every
page except the ones where a wallet signs (a script cannot send data to an
outside host with `fetch`), `default-src 'self'`, `object-src 'none'`,
`base-uri 'self'`, `form-action 'self'` and `frame-ancestors 'none'`.

The pages where a wallet signs (`/lap/session/`, `/lap/admin/worlds/`,
`/lap/admin/lab/`, `/panel/miembros/`, `/panel/roles/`, in every locale) also
open `connect-src` to `https:` and `wss:`, because the user chooses their
wallet's RPC host.

## Known limitations (residual risk)

- `style-src 'unsafe-inline'` stays on two kinds of page, in every locale: the
  ones where a wallet signs, listed above, because the wallet widget writes its
  styles at run time, and the archive's (`/communities/<id>/archivo/`), because
  the archive's own scripts do. A hash cannot follow either. A style injected
  there would not be stopped; it cannot run code, and `script-src` stays sealed.

## Reporting a vulnerability

Report privately through GitHub's *Report a vulnerability* on this
repository. Do not open a public issue.
