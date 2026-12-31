/** «Crear» (/crear/): the words of the cover, in the five UI languages. */
import type { SupportedLocale } from '@numinia/domain';

interface CreateDoor {
  readonly name: string;
  readonly text: string;
}

export interface CrearMessages {
  readonly title: string;
  readonly phrase: string;
  /** Without a session. */
  readonly phraseOut: string;
  /** The permissions could not be read. */
  readonly unavailable: string;
  readonly community: CreateDoor;
  readonly encounter: CreateDoor;
  readonly world: CreateDoor;
  /** What each card does. */
  readonly create: string;
  readonly write: string;
  readonly balance: string;
  readonly cancel: string;
}

export const CREAR_UI: Readonly<Record<SupportedLocale, CrearMessages>> = {
  es: {
    title: '¿Qué quieres crear?',
    phrase: 'Elige una carta.',
    phraseOut: 'Entra para ver todo lo que puedes crear.',
    unavailable: 'No se han podido comprobar tus permisos para convocar encuentros.',
    community: { name: 'Comunidad', text: 'Un sitio para tu gente.' },
    encounter: { name: 'Encuentro', text: 'Convoca a tu comunidad.' },
    world: { name: 'Mundo', text: 'Un espacio en 3D donde entrar.' },
    create: 'Crear',
    write: 'Escríbenos',
    balance: 'Con tu saldo',
    cancel: 'Cancelar',
  },
  en: {
    title: 'What do you want to create?',
    phrase: 'Pick a card.',
    phraseOut: 'Sign in to see everything you can create.',
    unavailable: 'We could not check whether you may call encounters.',
    community: { name: 'Community', text: 'A place for your people.' },
    encounter: { name: 'Encounter', text: 'Call your community together.' },
    world: { name: 'World', text: 'A 3D space to enter.' },
    create: 'Create',
    write: 'Write to us',
    balance: 'With your balance',
    cancel: 'Cancel',
  },
  ja: {
    title: '何を作りますか？',
    phrase: 'カードを選んでください。',
    phraseOut: 'ログインすると、作れるものがすべて表示されます。',
    unavailable: '集まりを開く権限を確認できませんでした。',
    community: { name: 'コミュニティ', text: '仲間のための場所。' },
    encounter: { name: '集まり', text: 'コミュニティに呼びかけましょう。' },
    world: { name: 'ワールド', text: '中に入れる3D空間。' },
    create: '作成',
    write: 'お問い合わせ',
    balance: '残高を使用',
    cancel: 'キャンセル',
  },
  ko: {
    title: '무엇을 만들까요?',
    phrase: '카드를 고르세요.',
    phraseOut: '로그인하면 만들 수 있는 것을 모두 볼 수 있습니다.',
    unavailable: '모임을 열 권한이 있는지 확인하지 못했습니다.',
    community: { name: '커뮤니티', text: '함께하는 사람들을 위한 곳.' },
    encounter: { name: '모임', text: '커뮤니티를 불러 모으세요.' },
    world: { name: '월드', text: '들어갈 수 있는 3D 공간.' },
    create: '만들기',
    write: '문의하기',
    balance: '잔액 사용',
    cancel: '취소',
  },
  'pt-br': {
    title: 'O que você quer criar?',
    phrase: 'Escolha uma carta.',
    phraseOut: 'Entre para ver tudo o que você pode criar.',
    unavailable: 'Não foi possível verificar suas permissões para convocar encontros.',
    community: { name: 'Comunidade', text: 'Um lugar para a sua gente.' },
    encounter: { name: 'Encontro', text: 'Convoque a sua comunidade.' },
    world: { name: 'Mundo', text: 'Um espaço em 3D para entrar.' },
    create: 'Criar',
    write: 'Escreva para nós',
    balance: 'Com seu saldo',
    cancel: 'Cancelar',
  },
};
