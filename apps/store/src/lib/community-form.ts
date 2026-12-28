/**
 * A community's form (2026-12-10): the shape it says it has when it is
 * founded — a group, an event or conference, a company, an institution or a
 * home. The founder picks it; nothing reads its website to guess it. It is a
 * field of its own in the register's front matter (`form`), beside the free
 * `kind` text, which a new card takes from it.
 */

/** The five forms, in the order the founding shows them. */
export const COMMUNITY_FORMS = ['group', 'event', 'company', 'institution', 'home'] as const;
export type CommunityForm = (typeof COMMUNITY_FORMS)[number];

/** The form a founding starts on: a group is «what a community is». */
export const DEFAULT_FORM: CommunityForm = 'group';

/** The icon each form wears in the founding. */
export const FORM_ICON: Readonly<
  Record<CommunityForm, 'users-three' | 'confetti' | 'storefront' | 'buildings' | 'house'>
> = {
  group: 'users-three',
  event: 'confetti',
  company: 'storefront',
  institution: 'buildings',
  home: 'house',
};

/** The `kind` a new card of each form is written with (the register keeps es and en). */
const FORM_KIND: Readonly<Record<CommunityForm, { readonly es: string; readonly en: string }>> = {
  group: { es: 'Grupo', en: 'Group' },
  event: { es: 'Evento o congreso', en: 'Event or conference' },
  company: { es: 'Empresa', en: 'Company' },
  institution: { es: 'Institución', en: 'Institution' },
  home: { es: 'Hogar', en: 'Home' },
};

/** The form a value names, or null when it names none. */
export function readForm(value: unknown): CommunityForm | null {
  return typeof value === 'string' && (COMMUNITY_FORMS as readonly string[]).includes(value)
    ? (value as CommunityForm)
    : null;
}

/** The `kind` a new card of the given form is written with. */
export function kindOfForm(form: CommunityForm): { readonly es: string; readonly en: string } {
  return { ...FORM_KIND[form] };
}
