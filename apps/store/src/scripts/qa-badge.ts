import {
  qaBarBeat,
  qaBarCanStop,
  qaBarNote,
  qaBarStopReachable,
  qaBarView,
  qaStage,
  qaVoiceWarning,
  shapeQa,
  type LabQa,
  type LabQaStage,
} from '../lib/lab';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@numinia/domain';
import { sessionHref } from '../components/lab/probar-datos';
import type { LabWords } from '../i18n/lab';
import { LUNA_FULL, LUNA_PHASE_MS, lunaPhase } from '../lib/luna-espera';

const QA_POLL_MS = 3000;
const QA_CLOSING_POLL_MS = 1000;
const QA_DONE_SHOWN_MS = 10000;

/**
 * The QA notice, floating at the top centre of every platform screen for the Oracle: while the lab says a platform QA session is running it shows only «QA», the clock,
 * a red recording dot and a square stop button (POST to the lab); a voice warning or a failed stop shows one line under it. After the stop it says the entry is being
 * published, then that it was. It lives in the shell, so leaving the Laboratory room does not hide it. Read straight from the browser every few seconds; the lab allows this
 * origin for those two orders only.
 */
function watchQa(origin: string, w: LabWords): void {
  const pick = <T extends HTMLElement>(selector: string): T | null =>
    document.querySelector<T>(selector);
  const bar = pick('[data-qa-badge]');
  const text = pick('[data-qa-badge-text]');
  const clock = pick('[data-qa-badge-clock]');
  const msg = pick('[data-qa-badge-msg]');
  const stop = pick<HTMLButtonElement>('[data-qa-badge-stop]');
  if (!bar || !text || !clock || !msg || !stop) return;
  let latest: LabQa | null = null;
  /** The id of the session being recorded: where the stop leads. */
  let session: string | null = null;
  let pressed = false;
  let failure = '';
  let readAt: number | null = null;
  let timer = 0;
  const moon = bar.querySelector('.qa-luna path');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let phase = 0;
  let moonTimer = 0;
  const drawMoon = (): void => {
    const { d, transform } = lunaPhase(reduced.matches ? LUNA_FULL : phase++);
    if (d) moon?.setAttribute('d', d);
    else moon?.removeAttribute('d');
    if (transform) moon?.setAttribute('transform', transform);
    else moon?.removeAttribute('transform');
  };
  const syncMoon = (): void => {
    window.clearInterval(moonTimer);
    if (bar.dataset['stage'] !== 'closing') return;
    phase = 0;
    drawMoon();
    if (!reduced.matches) moonTimer = window.setInterval(drawMoon, LUNA_PHASE_MS);
  };
  reduced.addEventListener('change', syncMoon);

  const draw = (): void => {
    const stage: LabQaStage = latest === null ? 'hidden' : qaStage(latest, pressed);
    // Only while recording: the closing is followed on the session's own page.
    bar.hidden = stage !== 'recording' && stage !== 'error';
    if (latest?.closing === 'error' && !pressed) bar.hidden = true;
    if (bar.dataset['stage'] !== stage) {
      bar.dataset['stage'] = stage;
      syncMoon();
    }
    if (latest === null || stage === 'hidden') return;
    const view = qaBarView(stage, latest, Date.now(), failure, {
      recording: w.qaRecording,
      closing: w.qaClosing,
      done: w.qaDone,
      failed: w.qaFailed,
      voiceLost: w.qaVoiceLost,
      voiceLow: w.qaVoiceLow,
    });
    const warning = stage === 'recording' ? qaVoiceWarning(latest) : null;
    if (warning === null) delete bar.dataset['voice'];
    else bar.dataset['voice'] = warning;
    text.textContent = view.state;
    clock.textContent = view.clock;
    clock.hidden = view.clock === '';
    stop.hidden = !view.stop;
    stop.disabled = false;
    msg.textContent = view.message;
    msg.hidden = view.message === '';
  };

  /**
   * Tell the workshop page in the room (the frames of the lab's origin) that this bar is on screen and can stop the session, again
   * on every paint (once a second) and at every change. The page drops its own Terminar, level and voice warning only while this
   * keeps coming, and takes them back at once when it says it cannot, or when it falls silent. Nothing here touches the recording.
   */
  const vouch = (): void => {
    const stage: LabQaStage = latest === null ? 'hidden' : qaStage(latest, pressed);
    const reachable = qaBarStopReachable(
      stop,
      (box) => {
        // Every box here is a real element; anything else counts as hidden.
        if (!(box instanceof Element))
          return { display: 'none', visibility: 'hidden', pointerEvents: 'none', opacity: '0' };
        const style = getComputedStyle(box);
        return {
          display: style.display,
          visibility: style.visibility,
          pointerEvents: style.pointerEvents,
          opacity: style.opacity,
        };
      },
      stop.getBoundingClientRect(),
    );
    const can = reachable && qaBarCanStop({ stage, failure, readAt, now: Date.now() });
    qaBarBeat(document.querySelectorAll('iframe'), origin, qaBarNote(!bar.hidden, can));
  };
  const paint = (): void => {
    draw();
    vouch();
  };
  window.addEventListener('pagehide', () => {
    latest = null;
    vouch();
  });

  const poll = async (): Promise<void> => {
    window.clearTimeout(timer);
    try {
      const response = await fetch(`${origin}/qa/api/plataforma/estado`, { cache: 'no-store' });
      const state = response.ok ? ((await response.json()) as { sesion?: unknown } | null) : null;
      if (typeof state?.sesion === 'string') session = state.sesion;
      const shaped = response.ok ? shapeQa(state) : null;
      if (shaped !== null) {
        latest = shaped;
        readAt = Date.now();
      } else if (!pressed) latest = null;
    } catch {
      if (!pressed) latest = null;
    }
    paint();
    if (pressed && latest !== null && qaStage(latest, pressed) === 'done') {
      window.setTimeout(() => {
        pressed = false;
        paint();
      }, QA_DONE_SHOWN_MS);
    }
    const closing = latest !== null && qaStage(latest, pressed) === 'closing';
    timer = window.setTimeout(() => void poll(), closing ? QA_CLOSING_POLL_MS : QA_POLL_MS);
  };

  stop.addEventListener('click', () => {
    stop.disabled = true;
    failure = '';
    fetch(`${origin}/qa/api/plataforma/terminar`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
      .then((response) => response.json() as Promise<{ ok?: unknown; error?: unknown }>)
      .then((answer) => {
        if (answer.ok === true) {
          pressed = true;
          if (session !== null) openSession(session);
        } else
          failure = `${w.qaFailed} ${typeof answer.error === 'string' ? answer.error : ''}`.trim();
      })
      .catch(() => {
        failure = w.qaFailed;
      })
      .finally(() => {
        paint();
        void poll();
      });
  });

  // The clock moves every second between two readings of the lab.
  window.setInterval(paint, 1000);
  void poll();
}

/** The page of that very session, where its closing is followed. */
function openSession(id: string): void {
  const page = document.documentElement.lang.toLowerCase();
  const locale =
    SUPPORTED_LOCALES.find((one) => one.toLowerCase() === page) ?? ('en' as SupportedLocale);
  window.location.assign(sessionHref(locale, `platform/${encodeURIComponent(id)}`));
}

/** The Oracle alone is told where the lab is (GET /api/admin/lab): anyone else gets silence. */
function begin(w: LabWords): void {
  fetch('/api/admin/lab', { headers: { accept: 'application/json' }, cache: 'no-store' })
    .then((response) =>
      response.ok ? (response.json() as Promise<{ lab?: { origin?: unknown } | null }>) : null,
    )
    .then((answer) => {
      const origin = answer?.lab?.origin;
      if (typeof origin === 'string') watchQa(origin, w);
    })
    .catch(() => undefined);
}

/**
 * Start the floating QA notice once the chrome's session read has unhidden the frame's Oracle marker
 * (`data-qa-oracle`); for any other rank nothing is asked and nothing shows.
 */
export function startQaBadge(): void {
  const raw = document.querySelector('script[data-qa-words]')?.textContent;
  if (!raw || !document.querySelector('[data-qa-badge]')) return;
  const w = JSON.parse(raw) as LabWords;
  const seen = (): boolean => document.querySelector('[data-qa-oracle]:not([hidden])') !== null;
  if (seen()) return begin(w);
  const watch = new MutationObserver(() => {
    if (!seen()) return;
    watch.disconnect();
    begin(w);
  });
  watch.observe(document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true });
}
