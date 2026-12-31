/**
 * Step definitions for the organization panel (features/panel.feature, QA
 * 2026-10-15; «La gente», 2026-10-16): the built /panel/ pages in the five
 * locales, the door in the account menu, the walls of the pages where the
 * wallet signs (Miembros and Roles) and Saldo's old members address, which
 * now only sends to the panel. Kept in their own file so the shared
 * acceptance.steps.mjs stays untouched.
 */
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Then } from '@cucumber/cucumber';
import { readFile, redirectOf } from './served-pages.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The words each page says in each language (the titles, the menu door, the mark). */
const LOCALES = [
  {
    prefix: '',
    summary: 'Overview',
    venues: 'Homes',
    gatherings: 'Gatherings',
    members: 'Members',
    roles: 'Roles',
    gente: 'Members',
    agents: 'Agents',
    balance: 'Balance',
    settings: 'Settings',
    panels: 'Panels',
    building: 'Under construction',
  },
  {
    prefix: 'es',
    summary: 'Resumen',
    venues: 'Mundos',
    gatherings: 'Encuentros',
    members: 'Miembros',
    roles: 'Roles',
    gente: 'Miembros',
    agents: 'Agentes',
    balance: 'Saldo',
    settings: 'Ajustes',
    panels: 'Paneles',
    building: 'En construcción',
  },
  {
    prefix: 'ja',
    summary: '概要',
    venues: '拠点',
    gatherings: '集まり',
    members: 'メンバー',
    roles: 'ロール',
    gente: 'ピープル',
    agents: 'エージェント',
    balance: '残高と利用状況',
    settings: '設定',
    panels: 'パネル',
    building: '準備中',
  },
  {
    prefix: 'ko',
    summary: '개요',
    venues: '거점',
    gatherings: '모임',
    members: '구성원',
    roles: '역할',
    gente: '사람들',
    agents: '에이전트',
    balance: '잔액과 사용량',
    settings: '설정',
    panels: '패널',
    building: '준비 중',
  },
  {
    prefix: 'pt-br',
    summary: 'Resumo',
    venues: 'Sedes',
    gatherings: 'Encontros',
    members: 'Membros',
    roles: 'Papéis',
    gente: 'Membros',
    agents: 'Agentes',
    balance: 'Saldo e uso',
    settings: 'Configurações',
    panels: 'Painéis',
    building: 'Em construção',
  },
];

/** The screens: the route under /panel/ and the piece each one is. */
const FACES = [
  { segment: '', piece: 'summary' },
  { segment: 'sedes/', piece: 'venues' },
  { segment: 'encuentros/', piece: 'gatherings' },
  { segment: 'miembros/', piece: 'members' },
  { segment: 'roles/', piece: 'roles' },
  { segment: 'gente/', piece: 'gente' },
  { segment: 'agentes/', piece: 'agents' },
  { segment: 'saldo/', piece: 'balance' },
  { segment: 'ajustes/', piece: 'settings' },
];

const PIECES = ['summary', 'gente', 'gatherings', 'venues', 'agents', 'balance', 'lab', 'settings'];
const BUILT = PIECES;
const SOON = ['memory', 'bazaar'];
const ROOMS = ['census', 'worlds', 'servers', 'prices', 'assets'];

const base = (prefix) => (prefix ? `/${prefix}` : '');

async function read(distDir, ...segments) {
  const file = path.join(distDir, ...segments);
  const html = await readFile(file, 'utf8').catch(() => null);
  assert.ok(html, `missing ${path.relative(distDir, file)}`);
  return html;
}

async function panelPage(distDir, prefix, segment) {
  return read(distDir, prefix, 'panel', segment, 'index.html');
}

/** Every page of the panel, with where it lives, for every locale. */
async function* panelPages(distDir) {
  for (const locale of LOCALES) {
    for (const face of FACES) {
      yield {
        locale,
        face,
        where: `${base(locale.prefix) || ''}/panel/${face.segment}`,
        html: await panelPage(distDir, locale.prefix, face.segment),
      };
    }
  }
}

/** The opening tag of the first element carrying `marker`. */
function tagWith(html, marker) {
  const at = html.indexOf(marker);
  if (at < 0) return null;
  const start = html.lastIndexOf('<', at);
  return html.slice(start, html.indexOf('>', at) + 1);
}

function attr(tag, name) {
  const match = new RegExp(`\\s${name}="([^"]*)"`).exec(tag ?? '');
  return match ? match[1] : null;
}

function hasFlag(tag, name) {
  return new RegExp(`\\s${name}(=""|\\s|>)`).test(tag ?? '');
}

/** The rail of a panel page: from its <nav> to the </nav>. */
function railOf(html, where) {
  const at = html.indexOf('data-org-rail');
  assert.ok(at >= 0, `${where}: no rail`);
  const start = html.lastIndexOf('<nav', at);
  return html.slice(start, html.indexOf('</nav>', at) + '</nav>'.length);
}

/** The rows of the rail's list: `{ id, tag, text }`. */
function rowsOf(rail) {
  const rows = [];
  const list = rail.slice(rail.indexOf('data-piece-list'));
  for (const match of list.matchAll(/<li\b[^>]*\bdata-piece="([a-z]+)"[^>]*>([\s\S]*?)<\/li>/g)) {
    rows.push({ id: match[1], tag: match[0].slice(0, match[0].indexOf('>') + 1), inner: match[2] });
  }
  return rows;
}

Then(
  'every locale has the panel, its homes, its members, its roles and its balance, each titled in its own words',
  async function () {
    for await (const { locale, face, where, html } of panelPages(this.distDir)) {
      const lang = locale.prefix || 'en';
      assert.ok(html.includes(`<html lang="${lang}"`), `${where}: not in «${lang}»`);
      const headings = html.match(/<h1\b[^>]*>([^<]*)<\/h1>/g) ?? [];
      assert.equal(headings.length, 1, `${where}: expected one h1, got ${headings.length}`);
      const title = locale[face.piece];
      assert.ok(headings[0].includes(`>${title}<`), `${where}: the h1 is not «${title}»`);
      assert.ok(
        html.includes(`<title>${title} — Numinia</title>`),
        `${where}: the title is not «${title}»`,
      );
    }
  },
);

Then('every panel page draws the rail of pieces the same way in every locale', async function () {
  for await (const { locale, where, html } of panelPages(this.distDir)) {
    const rail = railOf(html, where);
    const rows = rowsOf(rail);
    assert.deepEqual(
      rows.map((row) => row.id),
      PIECES,
      `${where}: the pieces are not the eight lines of a community's management, in its order`,
    );
    const prefix = base(locale.prefix);
    // With no organization known, the lines folded into a community open the person's lists.
    const hrefs = {
      summary: `${prefix}/communities/?tuyas=1`,
      venues: `${prefix}/panel/sedes/`,
      gatherings: `${prefix}/calendar/?tuyas=1`,
      gente: `${prefix}/communities/?tuyas=1`,
      agents: `${prefix}/communities/?tuyas=1`,
      balance: `${prefix}/panel/saldo/`,
      lab: `${prefix}/panel/lab/`,
      settings: `${prefix}/panel/ajustes/`,
    };
    for (const id of BUILT) {
      const link = tagWith(rail, `data-metric="panel-nav-${id}"`);
      assert.ok(link?.startsWith('<a '), `${where}: ${id} is not a link`);
      assert.equal(attr(link, 'href'), hrefs[id], `${where}: ${id} leads elsewhere`);
    }
    for (const id of BUILT) {
      const row = rows.find((entry) => entry.id === id);
      assert.ok(!hasFlag(row.tag, 'data-building'), `${where}: ${id} is marked as building`);
    }
    // The people are one line, the roles a tab of the settings, and the house's rooms the city's.
    for (const gone of ['members', 'roles', ...SOON]) {
      assert.ok(!rows.some((entry) => entry.id === gone), `${where}: ${gone} has a line`);
    }
  }
});

Then('no panel page links a piece that is not built', async function () {
  for await (const { where, html } of panelPages(this.distDir)) {
    const rail = railOf(html, where);
    // Eight lines and nothing else: not a room, not a piece under construction.
    assert.equal((rail.match(/<a\b/g) ?? []).length, BUILT.length, `${where}: rail links`);
    for (const id of SOON) {
      assert.ok(
        !html.includes(`data-metric="panel-nav-${id}"`),
        `${where}: ${id} is a link in the rail`,
      );
      assert.ok(!html.includes(`data-metric="panel-card-${id}"`), `${where}: ${id} is a card`);
    }
  }
});

Then(
  "no panel page carries the Oracle's rooms: they are the city's, not a community's",
  async function () {
    for await (const { where, html } of panelPages(this.distDir)) {
      assert.ok(!html.includes('data-org-rooms'), `${where}: a zone of rooms`);
      for (const room of ROOMS) {
        assert.ok(
          !html.includes(`data-metric="panel-room-${room}"`),
          `${where}: the room ${room} is linked`,
        );
      }
    }
  },
);

Then(
  "every locale's strip of places leads to the panel and to you, for people who are in",
  async function () {
    for (const locale of LOCALES) {
      const where = `${base(locale.prefix) || ''}/`;
      const html = await read(this.distDir, locale.prefix, 'index.html');
      const strip = /<nav class="tira"[^>]*>[\s\S]*?<\/nav>/.exec(html);
      assert.ok(strip, `${where}: no strip of places`);
      // One door to the panel: the strip knows where the panel is, no organization is named on every page.
      assert.equal(
        attr(strip[0].slice(0, strip[0].indexOf('>') + 1), 'data-panel-href'),
        `${base(locale.prefix)}/panel/`,
        `${where}: the strip's panel door leads elsewhere`,
      );
      // «+» and you show only to people who are in, in this order, after the city.
      const order = ['strip-city', 'strip-more', 'strip-you'].map((metric) =>
        strip[0].indexOf(`data-metric="${metric}"`),
      );
      assert.ok(!order.includes(-1), `${where}: a place of the strip is missing (${order})`);
      assert.deepEqual(
        [...order].sort((a, b) => a - b),
        order,
        `${where}: the strip is out of order`,
      );
      for (const metric of ['strip-more', 'strip-you']) {
        const tag = tagWith(strip[0], `data-metric="${metric}"`);
        assert.ok(
          hasFlag(tag, 'data-session-in'),
          `${where}: ${metric} shows to people who are out`,
        );
        assert.ok(hasFlag(tag, 'hidden'), `${where}: ${metric} is not hidden until the session`);
      }
      assert.ok(!strip[0].includes('data-org'), `${where}: the strip names an organization`);
    }
  },
);

Then(
  'the panel pages draw the community menu and light «Tú» and «Tus comunidades» on the phone',
  async function () {
    for await (const { where, html } of panelPages(this.distDir)) {
      const menu = /<aside class="rail menu-sitio"[^>]*>/.exec(html);
      const tabs = /<nav class="barra-movil"[\s\S]*?<\/nav>/.exec(html);
      const sheetAt = html.indexOf('<div id="hoja-tu"');
      const sheet = sheetAt < 0 ? null : [html.slice(sheetAt)];
      assert.ok(menu && tabs && sheet, `${where}: no menu, phone bar or sheet`);
      assert.equal(attr(menu[0], 'data-kind'), 'org', `${where}: the menu is not a community's`);
      assert.ok(hasFlag(menu[0], 'data-managing'), `${where}: the menu is not the management's`);
      assert.equal(
        attr(tagWith(tabs[0], 'data-metric="tab-you"'), 'aria-current'),
        'true',
        `${where}: phone bar`,
      );
      assert.equal(
        attr(tagWith(sheet[0], 'data-metric="sheet-your-communities"'), 'aria-current'),
        'true',
        `${where}: your sheet`,
      );
      assert.equal(
        attr(tagWith(tabs[0], 'data-metric="tab-communities"'), 'aria-current'),
        null,
        `${where}: Comunidades lit too`,
      );
    }
  },
);

Then(
  "the members and roles pages of the panel have the wallet's walls in every locale",
  async function () {
    const headers = (
      await readFile(path.join(repoRoot, 'apps/store/public/_headers'), 'utf8')
    ).split('\n');
    for (const locale of LOCALES) {
      for (const screen of ['miembros', 'roles']) {
        const route = `${base(locale.prefix)}/panel/${screen}/*`;
        const at = headers.indexOf(route);
        assert.ok(at >= 0, `_headers: no block for ${route}`);
        // The block runs while lines are indented. Cloudflare ADDS the headers of every matching rule
        // and the browser enforces them all, so the global strict policy must be detached first.
        const block = [];
        for (let i = at + 1; i < headers.length && /^\s+\S/.test(headers[i] ?? ''); i += 1) {
          block.push(headers[i]);
        }
        const detach = block.findIndex((l) => l.trim() === '! Content-Security-Policy');
        const set = block.findIndex((l) => l.includes('Content-Security-Policy:'));
        const policy = block[set] ?? '';
        assert.ok(set >= 0, `${route}: no policy under it`);
        assert.ok(
          detach >= 0 && detach < set,
          `${route}: must detach the global Content-Security-Policy before relaxing it`,
        );
        assert.ok(
          policy.includes("connect-src 'self' blob: https: wss:"),
          `${route}: no wss for WalletConnect`,
        );
        assert.ok(policy.includes('frame-src https:'), `${route}: no frame for the in-app wallets`);
      }
      // The old address only sends on: it loads no wallet, so it keeps the strict walls.
      const old = `${base(locale.prefix)}/saldo/miembros/*`;
      assert.ok(!headers.includes(old), `_headers: ${old} still relaxes the walls`);
    }
    // The same walls for the pages the Worker answers: the regular expression in the middleware.
    const source = await readFile(path.join(repoRoot, 'apps/store/src/middleware.ts'), 'utf8');
    const body = source.slice(source.indexOf('function isSessionPath'));
    const literal = /return\s+(\/(?:\\\/|[^/\n])+\/[a-z]*)\s*\.test\(/.exec(body);
    assert.ok(literal, 'middleware.ts: isSessionPath no longer returns a regular expression');
    const slash = literal[1].lastIndexOf('/');
    const isSession = new RegExp(literal[1].slice(1, slash), literal[1].slice(slash + 1));
    for (const locale of LOCALES) {
      const prefix = base(locale.prefix);
      for (const screen of ['miembros', 'roles']) {
        assert.ok(
          isSession.test(`${prefix}/panel/${screen}/`),
          `${prefix}/panel/${screen}/: no session walls`,
        );
      }
      assert.ok(!isSession.test(`${prefix}/panel/`), `${prefix}/panel/: walls it does not need`);
      assert.ok(
        !isSession.test(`${prefix}/panel/saldo/`),
        `${prefix}/panel/saldo/: walls it does not need`,
      );
      assert.ok(
        !isSession.test(`${prefix}/saldo/miembros/`),
        `${prefix}/saldo/miembros/: walls a page that only sends on does not need`,
      );
    }
  },
);

Then(
  "every locale's old members page of Saldo sends to its panel's Miembros, with a link, out of the index",
  async function () {
    const sitemap = await readFile(path.join(this.distDir, 'sitemap-0.xml'), 'utf8');
    for (const locale of LOCALES) {
      const prefix = base(locale.prefix);
      const where = `${prefix}/saldo/miembros/`;
      const to = `${prefix}/panel/miembros/`;
      const html = await read(this.distDir, locale.prefix, 'saldo', 'miembros', 'index.html');
      assert.ok(
        html.includes(`<meta http-equiv="refresh" content="0;url=${to}"`),
        `${where}: does not send to ${to}`,
      );
      assert.ok(html.includes(`<a href="${to}"`), `${where}: no link to ${to}`);
      assert.ok(html.includes('<meta name="robots" content="noindex"'), `${where}: no noindex`);
      // Nothing else is loaded on the way: no island, no wallet.
      assert.ok(!html.includes('<script'), `${where}: loads a script`);
      assert.ok(!sitemap.includes(`${where}<`), `${where}: listed in the sitemap`);
    }
  },
);

Then(
  "every locale's Saldo is one screen with no tabs, and its old addresses send to it",
  async function () {
    for (const locale of LOCALES) {
      const prefix = base(locale.prefix);
      const html = await read(this.distDir, locale.prefix, 'saldo', 'index.html');
      assert.ok(!html.includes('saldo-pestanas'), `${prefix}/saldo/: the retired tabs are back`);
      assert.ok(
        !html.includes(`href="${prefix}/saldo/miembros/"`),
        `${prefix}/saldo/: links members`,
      );
      for (const [old, to] of [
        ['consumo', '/saldo/'],
        ['facturas', '/saldo/?filter=topup'],
      ]) {
        const file = path.join(this.distDir, locale.prefix, 'saldo', old, 'index.html');
        assert.equal(await redirectOf(file), `${prefix}${to}`, `${prefix}/saldo/${old}/`);
      }
    }
  },
);

Then(
  "every locale's Encuentros page carries its communities' encounters from the register, and none kept on file",
  async function () {
    for (const locale of LOCALES) {
      const prefix = base(locale.prefix);
      const where = `${prefix}/panel/encuentros/`;
      const html = await panelPage(this.distDir, locale.prefix, 'encuentros/');
      // The island's props: Numen Games by its `team:`, with its encounter's page in this locale.
      assert.ok(
        html.includes('acc_t_2e2dd18c880ba974da1512dc7cde2431'),
        `${where}: Numen Games is not reached`,
      );
      assert.ok(
        html.includes(`${prefix}/rituals/numinia-anniversary-2026/`),
        `${where}: its encounter has no page in «${locale.prefix || 'en'}»`,
      );
      assert.ok(
        html.includes('/communities/numen-games/calendar.ics'),
        `${where}: no calendar to subscribe to`,
      );
      // A community the house keeps on file is listed under no account.
      assert.ok(
        !html.includes('/communities/adigital/calendar.ics'),
        `${where}: a community kept on file is listed`,
      );
    }
  },
);
