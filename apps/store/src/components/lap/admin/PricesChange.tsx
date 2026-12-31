/**
 * Preparing a change of tariff, the part in sight: each size with its price now
 * and the proposed one, and what an example fleet would leave with it. The
 * figures are the calculator's own (lib/prices.ts); nothing is worked out twice.
 */
import type { PricesChangeWords } from '../../../i18n/precios-pantalla';
import type { PricesRoomMessages } from '../../../i18n/prices';
import {
  fill,
  formatCents,
  formatMoney,
  sizeOrder,
  type Assumptions,
  type DeskVersion,
  type DraftForm,
  type FleetProfit,
  type FormProblems,
  type SizeForm,
} from '../../../lib/prices';
import { Controls, sizeName } from './PricesSections';

type Lang = string | undefined;

export function ChangeTable({
  form,
  current,
  problems,
  sizesInUse,
  loaded,
  room,
  words,
  lang,
  onSize,
}: {
  readonly form: DraftForm;
  /** The version in force: what «now» says. */
  readonly current: DeskVersion | null;
  readonly problems: FormProblems;
  readonly sizesInUse: readonly string[];
  /** The version just taken to the draft, if any. */
  readonly loaded: number | null;
  readonly room: PricesRoomMessages;
  readonly words: PricesChangeWords;
  readonly lang: Lang;
  readonly onSize: (key: string, patch: Partial<SizeForm>) => void;
}) {
  return (
    <section className="seccion" id="precios-propuesta" aria-label={words.proposal}>
      {loaded !== null && (
        <p className="estado llevada" role="status" data-loaded={loaded}>
          {fill(room.history.loaded, { n: loaded })}
        </p>
      )}
      <table className="tabla-propuesta">
        <thead>
          <tr>
            <th scope="col">{words.size}</th>
            <th scope="col">{words.now}</th>
            <th scope="col">{words.proposal}</th>
          </tr>
        </thead>
        <tbody>
          {sizeOrder(Object.keys(form.sizes)).map((key) => {
            const size = form.sizes[key];
            if (size === undefined) return null;
            const name = sizeName(key, room);
            const now = current?.sizes[key];
            const bad = problems.sizes[key];
            return (
              <tr key={key} data-proposal={key} data-included={size.included}>
                <th scope="row">{name}</th>
                <td>
                  {now === undefined
                    ? '—'
                    : fill(room.dialog.prices, {
                        r: formatCents(now.runningCentsPerDay, lang),
                        s: formatCents(now.stoppedCentsPerDay, lang),
                      })}
                </td>
                <td>
                  <div className="precios-par">
                    {(['running', 'stopped'] as const).map((field) => (
                      <label key={field} className="campo-precio">
                        <span>{room.card[field]}</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          value={size[field]}
                          aria-label={fill(
                            field === 'running' ? room.card.runningOf : room.card.stoppedOf,
                            { name },
                          )}
                          aria-invalid={bad?.[field] === true}
                          onChange={(event) => onSize(key, { [field]: event.currentTarget.value })}
                          data-metric={`prices-${field}`}
                        />
                      </label>
                    ))}
                  </div>
                  {bad !== undefined && (
                    <p className="fallo" role="alert">
                      {room.card.badAmount}
                    </p>
                  )}
                  {(!size.included || !sizesInUse.includes(key)) && (
                    <label className="interruptor">
                      <input
                        type="checkbox"
                        checked={size.included}
                        onChange={(event) => onSize(key, { included: event.currentTarget.checked })}
                        data-metric="prices-include"
                      />
                      <span>{room.card.inTariff}</span>
                    </label>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {problems.empty && (
        <p className="fallo" role="alert">
          {room.card.empty}
        </p>
      )}
      <p className="pista">{words.net}</p>
    </section>
  );
}

export function Effect({
  known,
  profit,
  assumptions,
  room,
  words,
  lang,
  onAssumptions,
}: {
  /** false while the form does not read: then no figure stands for it. */
  readonly known: boolean;
  readonly profit: FleetProfit;
  readonly assumptions: Assumptions;
  readonly room: PricesRoomMessages;
  readonly words: PricesChangeWords;
  readonly lang: Lang;
  readonly onAssumptions: (patch: Partial<Assumptions>) => void;
}) {
  const money = (euros: number | null): string => (euros === null ? '—' : formatMoney(euros, lang));
  // The same lines the whole calculation lists one by one.
  const spending =
    profit.machineCost === null
      ? null
      : profit.machineCost +
        profit.copies +
        profit.support +
        profit.stripe +
        profit.fixed +
        profit.extras;
  const figures = [
    ['income', words.income, profit.revenue],
    ['spending', words.spending, spending],
    ['profit', words.profit, profit.profit],
  ] as const;
  return (
    <section className="seccion" aria-labelledby="precios-efecto">
      <h2 id="precios-efecto" className="titulo-cambio">
        {words.effect}
      </h2>
      <dl className="cifras-cambio">
        {figures.map(([id, label, euros]) => (
          <div key={id}>
            <dt>{label}</dt>
            <dd data-effect={id}>{money(known ? euros : null)}</dd>
          </div>
        ))}
      </dl>
      <p className="pista">{room.fleet.title}</p>
      <Controls
        part="main"
        assumptions={assumptions}
        room={room}
        lang={lang}
        onChange={onAssumptions}
      />
    </section>
  );
}
