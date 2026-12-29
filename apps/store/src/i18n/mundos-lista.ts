/** Words of the list of worlds: the city's («Mundos») and a community's. */
import type { SupportedLocale } from '@numinia/domain';

export interface WorldListWords {
  readonly communityPhrase: string;
  readonly access: string;
  readonly isPublic: string;
  readonly isPrivate: string;
  readonly mayEnter: string;
  readonly server: string;
  readonly role: string;
  readonly lead: string;
  readonly member: string;
  readonly on: string;
  readonly off: string;
  readonly works: string;
  readonly manage: string;
  readonly enter: string;
  readonly power: string;
  /** The list's own order, before anybody chooses another. */
  readonly onFirst: string;
  readonly mineNone: string;
  readonly communityNone: string;
  readonly seeCity: string;
  readonly writeUs: string;
}

export const WORLD_LIST_UI: Readonly<Record<SupportedLocale, WorldListWords>> = {
  es: {
    onFirst: 'Encendidos primero',
    communityPhrase: 'Visita los espacios 3D de esta comunidad.',
    access: 'Acceso',
    isPublic: 'Público',
    isPrivate: 'Privado',
    mayEnter: 'Pueden entrar',
    server: 'Servidor',
    role: 'Tu papel',
    lead: 'Lo llevas',
    member: 'Miembro',
    on: 'Encendido',
    off: 'Apagado',
    works: 'En obras',
    manage: 'Gestionar',
    enter: 'Entrar',
    power: 'Encender o apagar',
    mineNone: 'Todavía no tienes mundos.',
    communityNone: 'Esta comunidad todavía no tiene mundos.',
    seeCity: 'Ver los mundos de la ciudad',
    writeUs: 'Escríbenos',
  },
  en: {
    onFirst: 'Running first',
    communityPhrase: 'Visit the 3D spaces of this community.',
    access: 'Access',
    isPublic: 'Public',
    isPrivate: 'Private',
    mayEnter: 'May enter',
    server: 'Server',
    role: 'Your role',
    lead: 'You run it',
    member: 'Member',
    on: 'On',
    off: 'Off',
    works: 'Works',
    manage: 'Manage',
    enter: 'Enter',
    power: 'Turn on or off',
    mineNone: 'You have no worlds yet.',
    communityNone: 'This community has no worlds yet.',
    seeCity: 'See the worlds of the city',
    writeUs: 'Write to us',
  },
  ja: {
    onFirst: '起動中を先に',
    communityPhrase: 'このコミュニティの3D空間を訪ねよう。',
    access: '公開範囲',
    isPublic: '公開',
    isPrivate: '非公開',
    mayEnter: '入れる人数',
    server: 'サーバー',
    role: 'あなたの役割',
    lead: '運営',
    member: 'メンバー',
    on: 'オン',
    off: 'オフ',
    works: '作業中',
    manage: '管理',
    enter: '入る',
    power: '電源の切り替え',
    mineNone: 'あなたのワールドはまだありません。',
    communityNone: 'このコミュニティにはまだワールドがありません。',
    seeCity: '街のワールドを見る',
    writeUs: 'お問い合わせ',
  },
  ko: {
    onFirst: '켜진 월드 먼저',
    communityPhrase: '이 커뮤니티의 3D 공간을 방문하세요.',
    access: '공개 범위',
    isPublic: '공개',
    isPrivate: '비공개',
    mayEnter: '입장 가능',
    server: '서버',
    role: '내 역할',
    lead: '운영',
    member: '멤버',
    on: '켜짐',
    off: '꺼짐',
    works: '작업 중',
    manage: '관리',
    enter: '입장',
    power: '켜기 또는 끄기',
    mineNone: '아직 내 월드가 없습니다.',
    communityNone: '이 커뮤니티에는 아직 월드가 없습니다.',
    seeCity: '도시의 월드 보기',
    writeUs: '문의하기',
  },
  'pt-br': {
    onFirst: 'Ligados primeiro',
    communityPhrase: 'Visite os espaços 3D desta comunidade.',
    access: 'Acesso',
    isPublic: 'Público',
    isPrivate: 'Privado',
    mayEnter: 'Podem entrar',
    server: 'Servidor',
    role: 'Seu papel',
    lead: 'Você cuida',
    member: 'Membro',
    on: 'Ligado',
    off: 'Desligado',
    works: 'Em obras',
    manage: 'Gerenciar',
    enter: 'Entrar',
    power: 'Ligar ou desligar',
    mineNone: 'Você ainda não tem mundos.',
    communityNone: 'Esta comunidade ainda não tem mundos.',
    seeCity: 'Ver os mundos da cidade',
    writeUs: 'Escreva para nós',
  },
};
