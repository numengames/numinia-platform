import { localeHref } from './app-nav';
import { LANGUAGE_ORDER } from './languages';

/** Both request-time and static rooms use the route's edition, never a browser
 * preference. The community id comes from the resolved record, not the URL. */
export function communityRoom(pathname: string, id: string) {
  const locale = LANGUAGE_ORDER.find((code) => pathname.startsWith(`/${code}/`)) ?? 'en';
  return { locale, home: localeHref(locale, `/communities/${id}/`) };
}
