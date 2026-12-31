/**
 * What the house knows of its machines that no visitor may read: their host
 * names, who rents them out and what they cost. Server side only: it reaches
 * a browser only inside an answer of the protected admin API, after the rank
 * check. scripts/machine-facts-guard.mjs loads this file with Node, so it has
 * no runtime import, and fails if any of it is in a public file.
 */

import type { MachineOffer } from './prices-data';
import type { ServerFacts } from './servers';
import type { FleetMachine } from './worlds';

/**
 * The fleet's machines, in the order the wizard offers them. A new machine
 * is a line here, plus its bootstrap line on the machine itself.
 */
export const FLEET_MACHINES: readonly FleetMachine[] = [
  { alias: 'open-1', host: 'vps-39c7f315.vps.ovh.net' },
  { alias: 'bronte-xs-ca-003', host: 'vps-1e2f105f.vps.ovh.ca' },
];

const UNWRITTEN = {
  provider: null,
  country: null,
  model: null,
  vcores: null,
  ramGb: null,
  eurMonth: null,
  renewsOn: null,
} as const;

const OVH = 'https://www.ovhcloud.com/';

/** The smallest machine of the provider's 2027 range, as its public page says. */
const VPS_1 = { model: 'VPS-1', vcores: 2, ramGb: 4, eurMonth: 3.81, monthly: true } as const;

/**
 * The house's servers, as the Oracle says: the two of the fleet are VPS-1;
 * the old one is thought to be a VPS-2 and waits for his word. What each
 * costs a month is the provider's public price for its model, net of VAT,
 * as the Oracle gave it; all three renew monthly, the day not written yet.
 */
export const SERVER_FACTS: Readonly<Record<string, ServerFacts>> = {
  'open-1': { ...UNWRITTEN, ...VPS_1, provider: 'OVH', providerUrl: OVH, country: 'FR' },
  'bronte-xs-ca-003': { ...UNWRITTEN, ...VPS_1, provider: 'OVH', providerUrl: OVH, country: 'CA' },
  'vps-76aa7afe': {
    ...UNWRITTEN,
    provider: 'OVH',
    providerUrl: OVH,
    model: 'VPS-2',
    vcores: 4,
    ramGb: 8,
    eurMonth: 7.21,
    monthly: true,
    unconfirmed: true,
  },
};

/** Every machine's host name by its alias, as the worlds room's answer carries them. */
export const MACHINE_HOSTS: Readonly<Record<string, string>> = Object.fromEntries(
  FLEET_MACHINES.map(({ alias, host }) => [alias, host]),
);

/** A machine's public host name by its alias; null for an alias the fleet does not list. */
export function privateMachineHost(alias: string): string | null {
  return MACHINE_HOSTS[alias] ?? null;
}

/** Who the fleet's machines are rented from, as the price room names it. */
export const PROVIDER_NAME = 'OVH';

const OFFERS_READ_ON = '2026-10-13';
const OVH_CATALOG = 'https://api.ovh.com/1.0/order/catalog/public/vps?ovhSubsidiary=ES';

/** The machines the price room's calculator can rent. */
export const RENT_OFFERS: readonly MachineOffer[] = [
  {
    key: 'VPS-2',
    vcores: 4,
    ramGb: 8,
    diskGb: 75,
    eurMonth: 8.49,
    readOn: OFFERS_READ_ON,
    source: OVH_CATALOG,
  },
  {
    key: 'VPS-3',
    vcores: 6,
    ramGb: 12,
    diskGb: 100,
    eurMonth: 12.24,
    readOn: OFFERS_READ_ON,
    source: OVH_CATALOG,
  },
  {
    key: 'VPS-4',
    vcores: 8,
    ramGb: 24,
    diskGb: 200,
    eurMonth: 23.49,
    readOn: OFFERS_READ_ON,
    source: OVH_CATALOG,
  },
];
