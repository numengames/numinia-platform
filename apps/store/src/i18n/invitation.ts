/**
 * Creating a community (2026-12-09): the words of the invitation's landing
 * page, /invitacion/?t=…, where a person from outside accepts to run a
 * community the house prepared. Five locales. `{name}` is the community's,
 * `{date}` the day the link runs out in the reader's language.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface InvitationMessages {
  readonly title: string;
  /** «Te han invitado a llevar {name}.» */
  readonly lead: string;
  readonly until: string;
  readonly accept: string;
  readonly accepting: string;
  readonly signIn: string;
  /** After accepting: «Ya llevas {name}.» */
  readonly done: string;
  readonly goTo: string;
  readonly accepted: string;
  readonly revoked: string;
  readonly expired: string;
  /** Under a closed invitation: where to go from here. */
  readonly askAgain: string;
  readonly unknown: string;
  readonly unavailable: string;
  /** The ask did not go through. */
  readonly failed: string;
  /** The link closed meanwhile, or the community has an owner already. */
  readonly taken: string;
}

export const INVITATION_UI: Record<SupportedLocale, InvitationMessages> = {
  es: {
    title: 'Invitación',
    lead: 'Te han invitado a llevar {name}.',
    until: 'Caduca el {date}.',
    accept: 'Aceptar',
    accepting: 'Aceptando…',
    signIn: 'Entrar para aceptar',
    done: 'Ya llevas {name}.',
    goTo: 'Ir a la comunidad',
    accepted: 'Esta invitación ya se aceptó.',
    revoked: 'Esta invitación se anuló.',
    expired: 'Esta invitación caducó.',
    askAgain: 'Pide otra a quien te la envió.',
    unknown: 'No encontramos esta invitación.',
    unavailable: 'No pudimos leer la invitación. Prueba de nuevo más tarde.',
    failed: 'No se pudo aceptar. Prueba de nuevo.',
    taken: 'La invitación ya no está abierta, o la comunidad ya tiene quien la lleve.',
  },
  en: {
    title: 'Invitation',
    lead: 'You have been invited to run {name}.',
    until: 'It runs out on {date}.',
    accept: 'Accept',
    accepting: 'Accepting…',
    signIn: 'Sign in to accept',
    done: 'You now run {name}.',
    goTo: 'Go to the community',
    accepted: 'This invitation was already accepted.',
    revoked: 'This invitation was withdrawn.',
    expired: 'This invitation expired.',
    askAgain: 'Ask whoever sent it for another.',
    unknown: 'We could not find this invitation.',
    unavailable: 'We could not read the invitation. Try again later.',
    failed: 'It could not be accepted. Try again.',
    taken: 'The invitation is no longer open, or the community already has someone running it.',
  },
  ja: {
    title: '招待',
    lead: '{name} を運営するよう招待されました。',
    until: '{date} まで有効です。',
    accept: '承認する',
    accepting: '承認中…',
    signIn: 'サインインして承認',
    done: '{name} を運営することになりました。',
    goTo: 'コミュニティへ',
    accepted: 'この招待はすでに承認されています。',
    revoked: 'この招待は取り消されました。',
    expired: 'この招待は期限切れです。',
    askAgain: '送ってきた人に新しい招待を頼んでください。',
    unknown: 'この招待が見つかりません。',
    unavailable: '招待を読み込めませんでした。しばらくしてからもう一度お試しください。',
    failed: '承認できませんでした。もう一度お試しください。',
    taken: '招待はもう有効ではないか、コミュニティにはすでに運営者がいます。',
  },
  ko: {
    title: '초대',
    lead: '{name}을(를) 운영하도록 초대받았습니다.',
    until: '{date}까지 유효합니다.',
    accept: '수락',
    accepting: '수락 중…',
    signIn: '로그인하여 수락',
    done: '이제 {name}을(를) 운영합니다.',
    goTo: '커뮤니티로 가기',
    accepted: '이 초대는 이미 수락되었습니다.',
    revoked: '이 초대는 취소되었습니다.',
    expired: '이 초대는 만료되었습니다.',
    askAgain: '보낸 사람에게 새 초대를 요청하세요.',
    unknown: '이 초대를 찾을 수 없습니다.',
    unavailable: '초대를 읽을 수 없습니다. 나중에 다시 시도하세요.',
    failed: '수락하지 못했습니다. 다시 시도하세요.',
    taken: '초대가 더 이상 열려 있지 않거나, 커뮤니티에 이미 운영자가 있습니다.',
  },
  'pt-br': {
    title: 'Convite',
    lead: 'Você foi convidado para levar {name}.',
    until: 'Expira em {date}.',
    accept: 'Aceitar',
    accepting: 'Aceitando…',
    signIn: 'Entrar para aceitar',
    done: 'Agora você leva {name}.',
    goTo: 'Ir para a comunidade',
    accepted: 'Este convite já foi aceito.',
    revoked: 'Este convite foi anulado.',
    expired: 'Este convite expirou.',
    askAgain: 'Peça outro a quem o enviou.',
    unknown: 'Não encontramos este convite.',
    unavailable: 'Não foi possível ler o convite. Tente de novo mais tarde.',
    failed: 'Não foi possível aceitar. Tente de novo.',
    taken: 'O convite não está mais aberto, ou a comunidade já tem quem a leve.',
  },
};
