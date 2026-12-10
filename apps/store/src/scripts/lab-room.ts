/**
 * The laboratory room, in the browser: it reads GET /api/admin/lab (an Oracle
 * alone passes) and draws one of three states — no lab configured, a lab that
 * does not answer, a lab that does. Text is only ever set as text; the two
 * links get an address only after lib/lab.ts has kept it to http(s).
 */
import { labView, type LabAnswer } from '../lib/lab';
import type { LabWords } from '../i18n/lab';

const pick = <T extends HTMLElement>(selector: string): T | null =>
  document.querySelector<T>(`[data-lab-room] ${selector}`);

function say(text: string): void {
  const note = pick('[data-lab-note]');
  if (note) note.textContent = text;
}

function show(selector: string, shown: boolean): void {
  const node = pick(selector);
  if (node) node.hidden = !shown;
}

function setText(selector: string, text: string): void {
  const node = pick(selector);
  if (node) node.textContent = text;
}

function link(selector: string, address: string | null): void {
  const node = pick<HTMLAnchorElement>(selector);
  if (!node) return;
  if (address === null) node.hidden = true;
  else {
    node.href = address;
    node.hidden = false;
  }
}

function draw(answer: LabAnswer, w: LabWords): void {
  const view = labView(answer);
  const lab = answer.lab;
  show('[data-lab-down]', view === 'down');
  show('[data-lab-up]', view === 'up');
  if (lab === null) return say(w.none);
  if (view === 'down') {
    say('');
    return setText('[data-lab-origin]', lab.origin);
  }
  say('');
  setText('[data-lab-name]', lab.world?.name ?? w.worldUnknown);
  const state = pick('[data-lab-state]');
  if (state) {
    state.textContent = lab.world === null ? '—' : lab.world.alive ? w.worldOn : w.worldOff;
    state.classList.toggle('encendido', lab.world?.alive === true);
    state.classList.toggle('apagado', lab.world !== null && !lab.world.alive);
  }
  const version = lab.version;
  const built =
    version?.built === null || version === null ? '' : ` · ${version.built ? w.built : w.notBuilt}`;
  setText(
    '[data-lab-engine]',
    version === null
      ? w.engineUnknown
      : `${[version.branch, version.commit].filter(Boolean).join(' · ')}${built}` ||
          w.engineUnknown,
  );
  setText(
    '[data-lab-session]',
    lab.session === null
      ? w.sessionNone
      : w.sessionSince.replace(
          '{date}',
          new Date(lab.session).toLocaleString(document.documentElement.lang),
        ),
  );
  link('[data-lab-open]', lab.door);
  link('[data-lab-enter]', lab.world?.alive === true ? lab.world.address : null);
}

export function startLabRoom(): void {
  const raw = document.querySelector('script[data-lab-words]')?.textContent;
  if (!raw) return;
  const w = JSON.parse(raw) as LabWords;
  fetch('/api/admin/lab', { headers: { accept: 'application/json' }, cache: 'no-store' })
    .then((response) => {
      if (response.status === 401 || response.status === 403) return say(w.forbidden);
      if (!response.ok) return say(w.failed);
      return response.json().then((answer: LabAnswer) => draw(answer, w));
    })
    .catch(() => say(w.failed));
}
