/** Words of the character page. */
import type { SupportedLocale } from '@numinia/domain';

export interface CharacterWords {
  readonly title: string;
  readonly phrase: string;
  readonly blank: string;
  readonly edit: string;
  readonly roll: string;
  readonly what: string;
  readonly who: string;
  readonly does: string;
  readonly won: string;
  readonly value: string;
  readonly reward: string;
  readonly search: string;
  readonly attributes: string;
  readonly competences: string;
  readonly aptitudes: string;
  readonly noWon: string;
  readonly seeAdventures: string;
  readonly create: string;
  readonly load: string;
  readonly blankSheet: string;
  readonly back: string;
  readonly speciesAsk: string;
  readonly choose: string;
  readonly chosen: string;
  readonly next: string;
  readonly random: string;
  readonly see3d: string;
  readonly portrait: string;
}

export const CHARACTER_UI: Readonly<Record<SupportedLocale, CharacterWords>> = {
  es: {
    title: 'Tu personaje',
    phrase: 'Tu personaje en Numinia.',
    blank: 'Todavía no has creado ninguno.',
    edit: 'Editar tu personaje',
    roll: 'Tirar el dado',
    what: 'Qué es',
    who: 'Quién es',
    does: 'Lo que sabe hacer',
    won: 'Lo que has ganado',
    value: 'Lo tuyo',
    reward: 'Recompensa',
    search: 'Buscar',
    attributes: 'Características',
    competences: 'Competencias',
    aptitudes: 'Aptitudes',
    noWon: 'Todavía no has ganado nada. Sale de las aventuras.',
    seeAdventures: 'Ver las aventuras',
    create: 'Crear el mío',
    load: 'Traer uno guardado',
    blankSheet: 'Imprimir hoja en blanco',
    back: 'Volver',
    speciesAsk: '¿De qué especie es?',
    choose: 'Elegir',
    chosen: 'Elegida',
    next: 'Seguir',
    random: 'Elegir por mí',
    see3d: 'Ver su avatar en 3D',
    portrait: 'Retrato de tu personaje',
  },
  en: {
    title: 'Your character',
    phrase: 'Your character in Numinia.',
    blank: 'You have not created one yet.',
    edit: 'Edit your character',
    roll: 'Roll the die',
    what: 'What it is',
    who: 'Who they are',
    does: 'What they can do',
    won: 'What you have earned',
    value: 'Yours',
    reward: 'Reward',
    search: 'Search',
    attributes: 'Attributes',
    competences: 'Competences',
    aptitudes: 'Aptitudes',
    noWon: 'You have not earned anything yet. It comes from the adventures.',
    seeAdventures: 'See the adventures',
    create: 'Create mine',
    load: 'Bring a saved one',
    blankSheet: 'Print a blank sheet',
    back: 'Back',
    speciesAsk: 'What species are they?',
    choose: 'Choose',
    chosen: 'Chosen',
    next: 'Continue',
    random: 'Choose for me',
    see3d: 'See the avatar in 3D',
    portrait: 'Portrait of your character',
  },
  ja: {
    title: 'あなたのキャラクター',
    phrase: 'ヌミニアのあなたのキャラクター。',
    blank: 'まだ作成していません。',
    edit: 'キャラクターを編集',
    roll: 'ダイスを振る',
    what: '種類',
    who: 'どんな人物か',
    does: 'できること',
    won: '獲得したもの',
    value: 'あなたの内容',
    reward: '報酬',
    search: '検索',
    attributes: '能力値',
    competences: '技能',
    aptitudes: '適性',
    noWon: 'まだ何も獲得していません。冒険で手に入ります。',
    seeAdventures: '冒険を見る',
    create: '自分のを作る',
    load: '保存したものを読み込む',
    blankSheet: '白紙のシートを印刷',
    back: '戻る',
    speciesAsk: '種族は何ですか？',
    choose: '選ぶ',
    chosen: '選択中',
    next: '次へ',
    random: 'おまかせ',
    see3d: 'アバターを3Dで見る',
    portrait: 'キャラクターの肖像',
  },
  ko: {
    title: '내 캐릭터',
    phrase: '누미니아의 내 캐릭터.',
    blank: '아직 만든 캐릭터가 없습니다.',
    edit: '캐릭터 수정',
    roll: '주사위 굴리기',
    what: '종류',
    who: '누구인지',
    does: '할 수 있는 것',
    won: '획득한 것',
    value: '내 정보',
    reward: '보상',
    search: '검색',
    attributes: '능력치',
    competences: '기량',
    aptitudes: '적성',
    noWon: '아직 획득한 것이 없습니다. 모험에서 얻을 수 있습니다.',
    seeAdventures: '모험 보기',
    create: '내 캐릭터 만들기',
    load: '저장한 캐릭터 가져오기',
    blankSheet: '빈 시트 인쇄',
    back: '뒤로',
    speciesAsk: '어떤 종족인가요?',
    choose: '선택',
    chosen: '선택됨',
    next: '계속',
    random: '대신 골라 주기',
    see3d: '아바타를 3D로 보기',
    portrait: '캐릭터 초상',
  },
  'pt-br': {
    title: 'Seu personagem',
    phrase: 'Seu personagem em Numínia.',
    blank: 'Você ainda não criou nenhum.',
    edit: 'Editar seu personagem',
    roll: 'Rolar o dado',
    what: 'O que é',
    who: 'Quem é',
    does: 'O que sabe fazer',
    won: 'O que você ganhou',
    value: 'O seu',
    reward: 'Recompensa',
    search: 'Buscar',
    attributes: 'Características',
    competences: 'Competências',
    aptitudes: 'Aptidões',
    noWon: 'Você ainda não ganhou nada. Vem das aventuras.',
    seeAdventures: 'Ver as aventuras',
    create: 'Criar o meu',
    load: 'Trazer um salvo',
    blankSheet: 'Imprimir ficha em branco',
    back: 'Voltar',
    speciesAsk: 'De que espécie é?',
    choose: 'Escolher',
    chosen: 'Escolhida',
    next: 'Continuar',
    random: 'Escolher por mim',
    see3d: 'Ver o avatar em 3D',
    portrait: 'Retrato do seu personagem',
  },
};
