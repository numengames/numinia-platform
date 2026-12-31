/**
 * What «Crear mundo» needs beyond a name and an owner: the address, the machine, the engine and the
 * limits, filled in by themselves and open to change, and the order itself. The checks are the worlds
 * room's own (WorldDialogs.tsx): the fleet as /api/admin/worlds says it, free name and address, the
 * DNS desk, an owner with balance for a world that starts on, and one request the Oracle's wallet
 * signs and the machine checks. It listens to the page's conversation and draws under it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SupportedLocale } from '@numinia/domain';
import type { CreateWorldMessages } from '../../i18n/crear-formularios';
import type { WorldsRoomMessages } from '../../i18n/worlds';
import { formatEuros, readStatement } from '../../lib/accounts';
import { localeHref } from '../../lib/app-nav';
import { addressFrom } from '../../lib/community-address';
import { placeWorlds, renameWorld, worldHref } from '../../lib/mundos';
import { accountOf, type OrgChoice } from '../../lib/org-choices';
import {
  WORLD_LIMITS,
  loadDescription,
  oneLine,
  saveDescription,
} from '../../lib/world-description-client';
import { hasBalanceToPowerOn } from '../../lib/world-power';
import {
  DEFAULT_IMAGE,
  ENGINE_NAMES,
  addressOwner,
  buildTag,
  draftToOrder,
  emptyDraft,
  engineOf,
  fill,
  inHouseZone,
  joinDomain,
  machineChoices,
  machineEngines,
  nameOwner,
  placeAllowed,
  problemFields,
  setMachineHosts,
  WORLD_ZONES,
  type Engine,
  type EngineRelease,
  type MachineSummary,
  type OrderDraft,
  type WorldCardInfo,
  type WorldRow,
} from '../../lib/worlds';
import { askAddress } from '../../lib/worlds-source';
import type { ConversationDetail } from '../../scripts/conversacion-cliente';
import { LunaEspera } from '../chrome/LunaEspera';
import {
  AddressLine,
  DnsWriteLine,
  Field,
  StepLine,
  useDnsWrite,
  type DnsState,
  type WorldPower,
} from '../lap/admin/WorldDialogs';
import { CodeBox } from '../lap/admin/WorldViews';
import { busy, useFleetAction } from '../lap/admin/fleet-action';
import { readTeams } from '../lap/admin/org-teams';

interface Fleet {
  readonly wallet: string | null;
  readonly machines: readonly MachineSummary[];
  readonly rows: readonly WorldRow[];
  readonly cards: readonly WorldCardInfo[];
  readonly engine: EngineRelease | null;
}
type Load =
  | { readonly at: 'loading' }
  | { readonly at: 'failed'; readonly forbidden: boolean }
  | { readonly at: 'ready'; readonly fleet: Fleet };

/** What was asked for, kept for when the machine takes it. */
interface Asked {
  readonly id: string;
  readonly name: string;
  readonly line: string;
  readonly owner: string;
  readonly accountId: string;
}

const NO_ROWS: readonly WorldRow[] = [];
const NO_CHOICES: readonly OrgChoice[] = [];

async function readFleet(): Promise<Load> {
  try {
    const response = await fetch('/api/admin/worlds');
    const data = (await response.json().catch(() => ({}))) as Partial<Fleet> & {
      hosts?: Readonly<Record<string, string>>;
    };
    if (!response.ok || !data.hosts) return { at: 'failed', forbidden: response.status === 403 };
    setMachineHosts(data.hosts);
    return {
      at: 'ready',
      fleet: {
        wallet: typeof data.wallet === 'string' ? data.wallet : null,
        machines: data.machines ?? [],
        rows: data.rows ?? [],
        cards: data.cards ?? [],
        engine: data.engine ?? null,
      },
    };
  } catch {
    return { at: 'failed', forbidden: false };
  }
}

/** An account's balance, from the statement Saldo reads; null when it cannot be read. */
async function readBalance(accountId: string): Promise<number | null> {
  try {
    const query = new URLSearchParams({ cuenta: accountId, rango: '7d' });
    const response = await fetch(`/api/saldo/statement?${query.toString()}`, {
      headers: { accept: 'application/json' },
    });
    const json: unknown = response.ok ? await response.json().catch(() => null) : null;
    return json === null ? null : (readStatement(json)?.balanceCents ?? null);
  } catch {
    return null;
  }
}

/** The world's id from its name; '' for a name with no letter or digit an address can hold. */
const idFrom = (name: string): string =>
  /[a-z0-9]/i.test(name.normalize('NFD')) ? addressFrom(name, []) : '';

const page = <T extends Element>(selector: string): T | null =>
  document.querySelector<T>(`[data-create-world="form"] ${selector}`);

export function WorldSetup({
  locale,
  room,
  t,
  sessionHref,
}: {
  readonly locale: SupportedLocale;
  readonly room: WorldsRoomMessages;
  readonly t: CreateWorldMessages;
  readonly sessionHref: string;
}) {
  const words = room.wizard;
  const [load, setLoad] = useState<Load>({ at: 'loading' });
  const [choices, setChoices] = useState<readonly OrgChoice[] | null>(NO_CHOICES);
  const [name, setName] = useState('');
  const [ownId, setOwnId] = useState<string | null>(null);
  const [ownLabel, setOwnLabel] = useState<string | null>(null);
  const [zone, setZone] = useState<string>(WORLD_ZONES[0]);
  const [draft, setDraft] = useState<OrderDraft>(() => emptyDraft());
  const [power, setPower] = useState<WorldPower>('on');
  const [dns, setDns] = useState<DnsState>('checking');
  const [dnsAttempt, retryDns] = useState(0);
  const [issue, setIssue] = useState('');
  const [topUp, setTopUp] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [notes, setNotes] = useState<readonly string[]>([]);
  const [mounted, setMounted] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  const asked = useRef<Asked | null>(null);

  const fleet = load.at === 'ready' ? load.fleet : null;
  const rows = fleet?.rows ?? NO_ROWS;
  const machines = useMemo(() => machineChoices(fleet?.machines ?? []), [fleet]);
  const listens = useCallback(
    (alias: string): boolean =>
      fleet?.machines.some((one) => one.alias === alias && one.listens.includes('events')) ?? false,
    [fleet],
  );
  const { step: flow, run, reset } = useFleetAction(fleet?.wallet ?? null, listens);
  const { dnsStep, prepare, resetDns } = useDnsWrite();

  const id = ownId ?? idFrom(name);
  const label = ownLabel ?? id;
  const server = machines.includes(draft.server) ? draft.server : (machines[0] ?? '');
  const domain = joinDomain(label, zone);
  const full = useMemo(
    () => ({ ...draft, id, card: id, server, domain }),
    [draft, id, server, domain],
  );
  const result = useMemo(() => draftToOrder(full), [full]);
  const marked = new Set('problems' in result ? problemFields(result.problems) : []);
  const owner = addressOwner(domain, rows);
  const ownerId = owner?.id;
  const ownerLegacy = owner?.legacy;
  const taken = nameOwner(id, rows);
  const offered = machineEngines(fleet?.machines.find((one) => one.alias === server));
  const drafted = engineOf(draft.image.trim());
  const engineOffered = drafted === null || offered.includes(drafted);
  const engineImage = (engine: Engine): string | null =>
    engine === 'numinia-engine' ? (fleet?.engine?.image ?? null) : DEFAULT_IMAGE;
  const sending = checking || busy(flow) || dnsStep.at === 'writing';
  const handedOver = flow.at === 'accepted' || flow.at === 'done';
  const set = (key: keyof OrderDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    setMounted(true);
    void readFleet().then(setLoad);
    void readTeams().then((teams) => setChoices(teams.at === 'ready' ? teams.choices : null));
  }, []);

  // The name typed in the conversation, and the owner's cards and list kept as one choice.
  useEffect(() => {
    const form = page<HTMLFormElement>('[data-conv-form]');
    const title = form?.elements.namedItem('name') as HTMLInputElement | null;
    const list = form?.elements.namedItem('owner') as HTMLSelectElement | null;
    if (!form || !title || !list) return;
    const cards = [...form.querySelectorAll<HTMLInputElement>('[name="ownerCard"]')];
    const follow = (event?: Event): void => {
      const from = event?.target;
      if (from instanceof HTMLInputElement && from.name === 'ownerCard') list.value = from.value;
      for (const card of cards) card.checked = card.value === list.value;
      setName(title.value);
      setIssue('');
    };
    // «Quitar» and «Atrás» of the review change a value without an event of its own.
    const again = (): void => follow();
    follow();
    form.addEventListener('input', follow);
    form.addEventListener('change', follow);
    const review = page<HTMLElement>('[data-conv-review]');
    review?.addEventListener('click', again);
    return () => {
      form.removeEventListener('input', follow);
      form.removeEventListener('change', follow);
      review?.removeEventListener('click', again);
    };
  }, []);

  // The organizations the page did not know when it was drawn, and the balance of the owners shown.
  useEffect(() => {
    if (!choices?.length) return;
    const list = page<HTMLSelectElement>('select[name="owner"]');
    for (const choice of choices)
      if (list && ![...list.options].some((option) => option.value === choice.key))
        list.add(new Option(choice.label, choice.key));
    for (const card of document.querySelectorAll<HTMLInputElement>('[name="ownerCard"]')) {
      const accountId = choices.find((choice) => choice.key === card.value)?.accountId;
      if (!accountId) continue;
      void readBalance(accountId).then((cents) => {
        const said = card.parentElement?.querySelector('.bj-anverso .bj-tira b');
        if (said && cents !== null) said.textContent = formatEuros(cents, locale);
      });
    }
  }, [choices, locale]);

  // Where the address points, asked of public DNS a moment after the last keystroke.
  useEffect(() => {
    if (server === '' || !inHouseZone(domain) || (ownerId !== undefined && !ownerLegacy)) return;
    let alive = true;
    setDns('checking');
    const timer = setTimeout(() => {
      void askAddress(fetch, domain, server).then((answer) => {
        if (alive) setDns(answer);
      });
    }, 600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [domain, server, ownerId, ownerLegacy, dnsAttempt]);

  /** Why the order cannot go yet, in the room's words; '' when it can. */
  const blocked = (): string => {
    if (fleet === null) return load.at === 'loading' ? room.loading : words.stepPlace;
    if (taken !== null)
      return fill(taken.leaving ? words.nameFreeing : words.nameTaken, { w: taken.id });
    if (marked.has('id') || marked.has('card')) return words.badName;
    if (dns === 'checking') return fill(words.dnsChecking, { d: domain });
    if (!machines.includes(server) || dns === 'unknown' || !placeAllowed(domain, owner, dns))
      return fill(words.invalid, { fields: words.stepPlace });
    if (!engineOffered) return fill(words.invalid, { fields: words.stepEngine });
    if (marked.size > 0)
      return fill(words.invalid, {
        fields: [...marked].map((field) => room.fieldNames[field]).join(', '),
      });
    return '';
  };

  const create = async (values: Readonly<Record<string, string>>): Promise<void> => {
    if (sending || handedOver) return;
    reset();
    resetDns();
    setTopUp(null);
    const why = blocked();
    setIssue(why);
    if (why !== '' || !('order' in result)) return;
    const choice = choices?.find((one) => one.key === values['owner']);
    if (choice === undefined) return setIssue(choices === null ? words.orgFailed : t.pickOne);
    setChecking(true);
    try {
      const account = await accountOf(fetch, choice);
      if (!account.ok) return setIssue(words.orgFailed);
      if (power === 'on') {
        const cents = await readBalance(account.accountId);
        if (cents === null) return setIssue(words.balanceFailed);
        if (!hasBalanceToPowerOn(cents)) {
          setTopUp(account.accountId);
          return setIssue(fill(words.balanceBlocked, { org: choice.label }));
        }
      }
      const { order } = result;
      // The address first: a world whose record the room writes gets it before the wallet signs.
      if (!(await prepare(dns, order.domain, order.server))) return;
      asked.current = {
        id: order.id,
        name: values['name'] ?? '',
        line: values['line'] ?? '',
        owner: choice.label,
        accountId: account.accountId,
      };
      void run({
        kind: 'CreateWorld',
        machine: order.server,
        world: order.id,
        domain: order.domain,
        image: order.image,
        memory: order.limits.memory,
        cpus: order.limits.cpus,
        maxUploadMb: order.limits.maxUploadMb,
      });
    } finally {
      setChecking(false);
    }
  };
  const latest = useRef(create);
  latest.current = create;
  useEffect(() => {
    const onTold = (event: Event): void => {
      void latest.current((event as CustomEvent<ConversationDetail>).detail.valores);
    };
    document.addEventListener('conversacion:enviar', onTold);
    return () => document.removeEventListener('conversacion:enviar', onTold);
  }, []);

  // The machine has the world: it is placed with its owner, named, and its card shown.
  useEffect(() => {
    const born = asked.current;
    if (!handedOver || born === null) return;
    asked.current = null;
    const made = page<HTMLElement>('[data-cm-made]');
    const tell = page<HTMLElement>('[data-cm-tell]');
    if (made && tell) {
      const say = (selector: string, text: string): void => {
        const line = made.querySelector(selector);
        if (line) line.textContent = text;
      };
      for (const said of made.querySelectorAll('.bj-carta [aria-label*="·"]'))
        said.setAttribute(
          'aria-label',
          (said.getAttribute('aria-label') ?? '').replace('·', () =>
            said.closest('.bj-pie') ? born.owner : born.name,
          ),
        );
      say('.bj-anverso .bj-nombre > span', born.name);
      say('.bj-anverso .bj-texto .bj-clamp', born.line);
      say('.bj-reverso .bj-frase .bj-clamp', born.line);
      say('.bj-anverso .bj-pie > .bj-dato:last-child b', born.owner);
      made.querySelector('[data-cm-enter]')?.setAttribute('href', worldHref(locale, born.id));
      tell.hidden = true;
      made.hidden = false;
      made.querySelector<HTMLElement>('h1')?.focus();
    }
    const note = (text: string): void => setNotes((current) => [...current, text]);
    void (async () => {
      const placed = await placeWorlds(fetch, [born.id], born.accountId);
      if (!placed.ok) note(fill(t.homeFailed, { o: born.owner }));
      if (!(await renameWorld(fetch, born.id, born.name)).ok) note(t.nameFailed);
      if (born.line === '') return;
      const view = placed.ok ? await loadDescription(fetch, born.id) : null;
      const line = oneLine(born.line);
      const card = line.length <= WORLD_LIMITS.card ? line : '';
      const saved =
        view !== null &&
        (
          await saveDescription(fetch, {
            world: born.id,
            card: locale === 'es' ? { es: card, en: '' } : { es: '', en: card },
            description: born.line,
          })
        ).ok;
      if (!saved) note(t.lineFailed);
    })();
  }, [handedOver, locale, t]);

  const addressReady = inHouseZone(domain) && (owner === null || owner.legacy);
  const status = mounted ? page<HTMLElement>('[data-cm-status]') : null;
  const after = mounted ? page<HTMLElement>('[data-cm-notes]') : null;
  const failed =
    issue !== '' || dnsStep.at === 'failed' || flow.at === 'failed' || load.at === 'failed';

  return (
    <div data-worlds-panel="" className="cm-tecnica">
      {name.trim() !== '' && (
        <p className="nota">
          {words.domainLabel}: <code>{domain === '' ? '—' : domain}</code>
        </p>
      )}
      <details ref={details}>
        <summary data-metric="create-world-technical">{t.technical}</summary>
        {load.at === 'loading' && (
          <p className="estado">
            <LunaEspera /> {room.loading}
          </p>
        )}
        {fleet !== null && (
          <div className="cm-campos">
            {fleet.cards.length > 0 && (
              <label className="campo" htmlFor="cm-ficha">
                <span className="etiqueta">{words.cardLabel}</span>
                <select
                  id="cm-ficha"
                  value={fleet.cards.some((card) => card.slug === id) ? id : ''}
                  onChange={(event) => setOwnId(event.target.value || null)}
                  data-metric="worlds-wizard-card"
                >
                  <option value="">—</option>
                  {fleet.cards.map((card) => (
                    <option key={card.slug} value={card.slug}>
                      {card.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Field
              id="cm-id"
              label={words.idLabel}
              hint={words.idHint}
              value={id}
              invalid={id !== '' && (marked.has('id') || taken !== null)}
              onChange={setOwnId}
            />
            <label className="campo" htmlFor="cm-servidor">
              <span className="etiqueta">{words.serverLabel}</span>
              <select
                id="cm-servidor"
                value={server}
                onChange={(event) => set('server')(event.target.value)}
                data-metric="worlds-field"
              >
                {machines.map((machine) => (
                  <option key={machine} value={machine}>
                    {machine}
                  </option>
                ))}
              </select>
              <span className="pista">{words.serverHint}</span>
            </label>
            <div className="campo">
              <label className="etiqueta" htmlFor="cm-dominio">
                {words.domainLabel} <span className="pista">{label.length}/63</span>
              </label>
              <div className="direccion-campo">
                <input
                  id="cm-dominio"
                  className="mono"
                  value={label}
                  aria-invalid={label !== '' && !inHouseZone(domain)}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={63}
                  onChange={(event) => setOwnLabel(event.target.value)}
                  data-metric="worlds-field"
                />
                <span className="mono zona-punto" aria-hidden="true">
                  .
                </span>
                <select
                  aria-label={words.zoneLabel}
                  className="mono"
                  value={zone}
                  onChange={(event) => setZone(event.target.value)}
                  data-metric="worlds-field"
                >
                  {WORLD_ZONES.map((candidate) => (
                    <option key={candidate} value={candidate}>
                      {candidate}
                    </option>
                  ))}
                </select>
              </div>
              {dns === 'unknown' && addressReady ? (
                <div role="alert">
                  {fill(words.checkAddress, { d: domain })}{' '}
                  <button
                    type="button"
                    className="btn btn-fantasma"
                    onClick={() => retryDns((n) => n + 1)}
                    data-metric="worlds-wizard-dns-retry"
                  >
                    {room.retry}
                  </button>
                </div>
              ) : (
                <AddressLine domain={domain} machine={server} owner={owner} dns={dns} room={room} />
              )}
            </div>
            <div className="campo">
              <span className="etiqueta">{words.engineLabel}</span>
              <div className="fichas" role="group" aria-label={words.engineLabel}>
                {offered.map((engine) => {
                  const image = engineImage(engine);
                  return (
                    <button
                      key={engine}
                      type="button"
                      className="ficha-mundo ficha-motor"
                      aria-pressed={drafted === engine}
                      disabled={image === null}
                      onClick={() => {
                        if (image !== null) set('image')(image);
                      }}
                      data-engine={engine}
                      data-metric="worlds-wizard-engine"
                    >
                      <span>{ENGINE_NAMES[engine]}</span>
                      <span className="pista mono">
                        {image === null ? words.engineNoRelease : buildTag(image)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <Field
              id="cm-motor"
              label={words.imageLabel}
              hint={words.imageHint}
              value={draft.image}
              invalid={marked.has('image') || !engineOffered}
              onChange={set('image')}
            />
            <div className="trio">
              <Field
                id="cm-memoria"
                label={words.memoryLabel}
                value={draft.memory}
                invalid={marked.has('memory')}
                onChange={set('memory')}
              />
              <Field
                id="cm-cpu"
                label={words.cpusLabel}
                value={draft.cpus}
                invalid={marked.has('cpus')}
                onChange={set('cpus')}
              />
              <Field
                id="cm-subida"
                label={words.uploadLabel}
                value={draft.maxUploadMb}
                invalid={marked.has('upload')}
                onChange={set('maxUploadMb')}
              />
            </div>
            <p className="pista">{words.capacityHint}</p>
            <div className="campo" data-power-choice>
              <span className="etiqueta">{words.powerLabel}</span>
              <div role="radiogroup" aria-label={words.powerLabel} className="fichas">
                {(['on', 'off'] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    role="radio"
                    aria-checked={power === choice}
                    aria-pressed={power === choice}
                    className="ficha-mundo"
                    onClick={() => setPower(choice)}
                    data-metric="worlds-wizard-power"
                    data-power={choice}
                  >
                    {choice === 'on' ? words.powerOn : words.powerOff}
                  </button>
                ))}
              </div>
              <span className="pista">{words.powerHint}</span>
            </div>
          </div>
        )}
      </details>

      {status !== null &&
        !handedOver &&
        createPortal(
          <div data-worlds-panel="" className="cm-estado">
            {load.at === 'failed' && (
              <p className="crear-fallo" role="alert">
                {load.forbidden
                  ? room.problems.notOracle
                  : fill(room.failed, { detail: 'api/admin/worlds' })}{' '}
                {!load.forbidden && (
                  <button
                    type="button"
                    className="btn btn-fantasma"
                    onClick={() => {
                      setLoad({ at: 'loading' });
                      void readFleet().then(setLoad);
                    }}
                    data-metric="worlds-retry"
                  >
                    {room.retry}
                  </button>
                )}
              </p>
            )}
            {checking && (
              <p className="estado">
                <LunaEspera /> {words.balanceChecking}
              </p>
            )}
            {issue !== '' && (
              <p className="crear-fallo" role="alert" data-cm-issue>
                {issue}{' '}
                {topUp !== null && (
                  <a
                    href={`${localeHref(locale, '/saldo/')}?${new URLSearchParams({
                      org: topUp,
                      volver: `${window.location.pathname}${window.location.search}`,
                    }).toString()}`}
                    data-metric="worlds-wizard-topup"
                  >
                    {words.topUpLink}
                  </a>
                )}
              </p>
            )}
            <DnsWriteLine step={dnsStep} domain={domain} machine={server} room={room} />
            <StepLine step={flow} machine={server} room={room} sessionHref={sessionHref} />
            {failed && load.at === 'ready' && (
              <button
                type="button"
                className="btn btn-fantasma"
                onClick={() => {
                  page<HTMLButtonElement>(
                    '[data-conv-review]:not([hidden]) [data-conv-back]',
                  )?.click();
                  if (details.current) {
                    details.current.open = true;
                    details.current.scrollIntoView({ block: 'start' });
                  }
                }}
                data-metric="create-world-technical-open"
              >
                {t.technical}
              </button>
            )}
          </div>,
          status,
        )}
      {after !== null &&
        handedOver &&
        createPortal(
          <div data-worlds-panel="" className="cm-estado">
            {notes.map((text) => (
              <p key={text} className="crear-fallo" role="alert">
                {text}
              </p>
            ))}
            {flow.code !== null && (
              <>
                <p className="etiqueta">{fill(room.code.shown, { t: name })}</p>
                <CodeBox code={flow.code} room={room} />
                <p className="nota">{fill(room.code.chat, { code: flow.code })}</p>
              </>
            )}
          </div>,
          after,
        )}
    </div>
  );
}
