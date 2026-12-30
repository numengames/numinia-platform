/**
 * What the Bazaar lists: the public archive, and a home's own things. The home
 * half is private to this machine: only the server calls it, for its own people.
 */
import type { SupportedLocale } from '@numinia/domain';
import { BAZAR_UI } from '../../i18n/bazar';
import type { BazaarItem } from '../../lib/bazaar';
import { objectHref } from '../../lib/bazaar-view';
import { sizeText } from '../../lib/format-size';
import type { HouseData } from '../../lib/house-data';
import { piezasDe } from '../casa/casa-hardware';
import { animalesDe, fotosDe } from '../../lib/mascotas';
import { fotosVehiculo, vehiculosDe } from '../../lib/vehiculos';
import { llavesDe } from '../casa/casa-llaves';
import { elementosDe } from '../casa/casa-software';
import { inventoryVisual } from '../casa/inventario-visual';
import type { ListItem, PieceIcon, PieceImage } from '../piezas/tipos';

export const KINDS = [
  { id: 'object', icon: 'cube' },
  { id: 'avatar', icon: 'user' },
  { id: 'world', icon: 'planet' },
  { id: 'sound', icon: 'music-notes' },
  { id: 'video', icon: 'monitor' },
  { id: 'image', icon: 'file-text' },
  { id: 'pet', icon: 'sparkle' },
  { id: 'vehicle', icon: 'compass' },
  { id: 'software', icon: 'wrench' },
  { id: 'key', icon: 'lock-key' },
] as const satisfies readonly { id: string; icon: PieceIcon }[];

type KindId = (typeof KINDS)[number]['id'];

const OF_CATEGORY: Readonly<Record<BazaarItem['category'], KindId>> = {
  models: 'object',
  avatars: 'avatar',
  worlds: 'world',
  audio: 'sound',
  video: 'video',
  images: 'image',
};

const MB = 1024 * 1024;

interface Thing {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  readonly kind: KindId;
  readonly image?: PieceImage | undefined;
  readonly format?: string | undefined;
  readonly bytes?: number | undefined;
  readonly license?: string | undefined;
  readonly members?: boolean;
  readonly real?: boolean;
  readonly text?: string | undefined;
}

function toItem(thing: Thing, locale: SupportedLocale): ListItem {
  const t = BAZAR_UI[locale];
  const at = KINDS.findIndex((k) => k.id === thing.kind);
  const kind = t.k[at]!;
  const icon = KINDS[at]!.icon;
  const weight = thing.bytes ? (sizeText(thing.bytes, locale) ?? undefined) : undefined;
  const format = thing.format?.toUpperCase();
  const file = [format, weight].filter(Boolean).join(' — ') || kind;
  const terms = thing.members ? t.members : (thing.license ?? '—');
  const size = !thing.bytes
    ? null
    : thing.bytes < 5 * MB
      ? 'light'
      : thing.bytes < 25 * MB
        ? 'normal'
        : 'heavy';
  return {
    id: thing.id,
    name: thing.name,
    href: thing.href,
    kind,
    icon,
    ...(thing.image ? { image: thing.image } : {}),
    ...(thing.text ? { text: thing.text } : {}),
    bottom: [
      { etiqueta: t.format, valor: file, icono: 'package' },
      {
        etiqueta: thing.members ? t.seen : t.license,
        valor: terms,
        icono: thing.members ? 'users' : 'scroll',
      },
    ],
    cells: {
      kind,
      format,
      weight: weight && thing.bytes ? { text: weight, sort: thing.bytes } : undefined,
      license: thing.license,
      seen: thing.members ? t.members : t.everyone,
    },
    filters: [
      thing.kind,
      thing.real ? 'real' : 'virtual',
      ...(thing.format ? [`f-${thing.format}`] : []),
      ...(size ? [size] : []),
      ...(thing.license ? [thing.license.toUpperCase().startsWith('CC0') ? 'cc0' : 'other'] : []),
      thing.members ? 'members' : 'everyone',
    ],
  };
}

export function archiveItems(assets: readonly BazaarItem[], locale: SupportedLocale): ListItem[] {
  return assets.map((asset) => {
    return toItem(
      {
        id: asset.id,
        name: asset.name,
        href: objectHref(locale, asset.id),
        kind: OF_CATEGORY[asset.category],
        image: asset.thumbnailUrl ? { src: asset.thumbnailUrl } : undefined,
        format: asset.format,
        bytes: asset.sizeBytes ?? undefined,
        license: asset.license ?? undefined,
      },
      locale,
    );
  });
}

/**
 * A home's own things. `home` is the community's address, ending in a slash. Each opens its room's own
 * page: care, photos, papers and what names it are done there, and the short sheet (bazar/<thing>/) has none.
 */
export function houseItems(house: HouseData, home: string, locale: SupportedLocale): ListItem[] {
  const t = BAZAR_UI[locale];
  const photo = (src: string | undefined): PieceImage | undefined => (src ? { src } : undefined);
  const things: Thing[] = [
    ...piezasDe(house).map((p): Thing => ({
      id: `inv-${p.id}`,
      name: p.name,
      href: `${home}inventario/${p.id}/`,
      kind: 'object',
      image: inventoryVisual(p).image,
      real: true,
      text: p.clase === 'compra' ? t.buy : undefined,
    })),
    ...animalesDe(house).map((a): Thing => ({
      id: `pet-${a.id}`,
      name: a.name,
      href: `${home}mascotas/${a.id}/`,
      kind: 'pet',
      image: photo(fotosDe(a.row)[0]?.src),
      real: true,
    })),
    ...vehiculosDe(house).map((v): Thing => ({
      id: `veh-${v.id}`,
      name: v.name,
      href: `${home}vehiculos/${v.id}/`,
      kind: 'vehicle',
      image: photo(fotosVehiculo(v.row)[0]?.src),
      real: true,
    })),
    ...elementosDe(house).map((s): Thing => ({
      id: `sw-${s.id}`,
      name: s.name,
      href: `${home}software/${s.id}/`,
      kind: 'software',
    })),
    // A key shows its name and nothing else.
    ...llavesDe(house).map((k): Thing => ({
      id: `key-${k.id}`,
      name: k.name,
      href: `${home}llaves/${k.id}/`,
      kind: 'key',
    })),
  ];
  return things.map((thing) => toItem({ ...thing, members: true }, locale));
}
