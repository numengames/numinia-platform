/** The words of the laboratory's «Library» room (/lap/admin/lab/biblioteca/), in the five locales. */
import type { SupportedLocale } from '@numinia/domain';
import type { LibraryState } from '../lib/lab-library';

export type LibraryKind = 'study' | 'screen' | 'component' | 'template';

export interface LabLibraryWords {
  /** At most 11 words. */
  readonly phrase: string;
  readonly keepReading: string;
  readonly search: string;
  readonly noMatch: string;
  readonly bazaar: string;
  readonly kind: Readonly<Record<LibraryKind, string>>;
  readonly col: Readonly<
    Record<'name' | 'about' | 'measured' | 'listen' | 'state' | 'where', string>
  >;
  readonly what: string;
  readonly where: Readonly<Record<'platform' | 'engine' | 'document', string>>;
  readonly state: Readonly<Record<LibraryState, string>>;
  /** The workshop does not answer. */
  readonly silent: string;
  /** {n} */
  readonly minutes: string;
  /** {date} */
  readonly measured: string;
  readonly absent: string;
  readonly unread: string;
  readonly back: string;
  readonly test: string;
  readonly sample: string;
  readonly usedHere: string;
  readonly use: string;
  readonly copied: string;
  readonly byHand: string;
  readonly inWorkshop: string;
  readonly searchScreen: string;
  readonly noScreens: string;
  readonly noScreen: string;
}

const es: LabLibraryWords = {
  phrase: 'Lo que hemos estudiado y las piezas de la casa.',
  keepReading: 'Seguir leyendo',
  search: 'Buscar un estudio o una pieza…',
  noMatch: 'No hay nada con ese nombre en la Biblioteca.',
  bazaar: 'Buscar en el Bazar',
  kind: {
    study: 'Estudio',
    screen: 'Pantalla',
    component: 'Componente',
    template: 'Plantilla',
  },
  col: {
    name: 'Nombre',
    about: 'De qué trata',
    measured: 'Medido',
    listen: 'Escuchar',
    state: 'Estado',
    where: 'Dónde se usa',
  },
  what: 'Qué es',
  where: {
    platform: 'Plataforma',
    engine: 'Motor',
    document: 'Documento',
  },
  state: {
    'in-use': 'En uso',
    approved: 'Aprobada',
    proposed: 'Propuesta',
    partial: 'A medias',
    absent: 'No la hay',
  },
  silent: 'El taller no responde: ahora solo se ven los componentes.',
  minutes: '{n} min',
  measured: 'medido el {date}',
  absent: 'Eso no está en la Biblioteca.',
  unread: 'El estudio no se puede leer ahora.',
  back: 'Volver a la Biblioteca',
  test: 'Probar',
  sample: 'Muestra: se mira, no se toca.',
  usedHere: 'Se usa aquí',
  use: 'Copiar el código',
  copied: 'Código copiado',
  byHand: 'No se ha podido copiar. Cópialo de aquí:',
  inWorkshop: 'Verla en el taller',
  searchScreen: 'Buscar una pantalla…',
  noScreens: 'No hay ninguna pantalla con ese nombre.',
  noScreen: 'Todavía no se usa en ninguna pantalla.',
};

const en: LabLibraryWords = {
  phrase: 'What we have studied and the pieces of the house.',
  keepReading: 'Keep reading',
  search: 'Search for a study or a piece…',
  noMatch: 'Nothing in the Library has that name.',
  bazaar: 'Search the Bazaar',
  kind: {
    study: 'Study',
    screen: 'Screen',
    component: 'Component',
    template: 'Template',
  },
  col: {
    name: 'Name',
    about: 'What it is about',
    measured: 'Measured',
    listen: 'Listen',
    state: 'State',
    where: 'Where it is used',
  },
  what: 'What it is',
  where: {
    platform: 'Platform',
    engine: 'Engine',
    document: 'Document',
  },
  state: {
    'in-use': 'In use',
    approved: 'Approved',
    proposed: 'Proposed',
    partial: 'Halfway',
    absent: 'Not there',
  },
  silent: 'The workshop is not answering: only the components can be seen now.',
  minutes: '{n} min',
  measured: 'measured on {date}',
  absent: 'That is not in the Library.',
  unread: 'The study cannot be read right now.',
  back: 'Back to the Library',
  test: 'Test',
  sample: 'A sample: to look at, not to press.',
  usedHere: 'Used here',
  use: 'Copy the code',
  copied: 'Code copied',
  byHand: 'It could not be copied. Copy it from here:',
  inWorkshop: 'See it in the workshop',
  searchScreen: 'Search for a screen…',
  noScreens: 'No screen has that name.',
  noScreen: 'No screen uses it yet.',
};

const ja: LabLibraryWords = {
  phrase: 'これまでの研究と、この家の部品。',
  keepReading: '続きを読む',
  search: '研究や部品を検索…',
  noMatch: 'ライブラリにその名前のものはありません。',
  bazaar: 'バザールで検索',
  kind: {
    study: '研究',
    screen: '画面',
    component: 'コンポーネント',
    template: 'テンプレート',
  },
  col: {
    name: '名前',
    about: '内容',
    measured: '計測日',
    listen: '聞く',
    state: '状態',
    where: '使用場所',
  },
  what: '種類',
  where: {
    platform: 'プラットフォーム',
    engine: 'エンジン',
    document: '文書',
  },
  state: {
    'in-use': '使用中',
    approved: '承認済み',
    proposed: '提案',
    partial: '途中',
    absent: 'なし',
  },
  silent: '工房が応答していません。今はコンポーネントだけが見られます。',
  minutes: '{n}分',
  measured: '{date}に計測',
  absent: 'ライブラリにありません。',
  unread: 'この研究は今読めません。',
  back: 'ライブラリに戻る',
  test: '試す',
  sample: '見本です。操作はできません。',
  usedHere: 'ここで使用',
  use: 'コードをコピー',
  copied: 'コードをコピーしました',
  byHand: 'コピーできませんでした。ここからコピーしてください：',
  inWorkshop: '工房で見る',
  searchScreen: '画面を検索…',
  noScreens: 'その名前の画面はありません。',
  noScreen: 'まだどの画面でも使われていません。',
};

const ko: LabLibraryWords = {
  phrase: '지금까지의 연구와 이 집의 부품.',
  keepReading: '이어서 읽기',
  search: '연구나 부품 검색…',
  noMatch: '자료실에 그런 이름이 없습니다.',
  bazaar: '바자에서 검색',
  kind: {
    study: '연구',
    screen: '화면',
    component: '컴포넌트',
    template: '템플릿',
  },
  col: {
    name: '이름',
    about: '내용',
    measured: '측정일',
    listen: '듣기',
    state: '상태',
    where: '사용 위치',
  },
  what: '종류',
  where: {
    platform: '플랫폼',
    engine: '엔진',
    document: '문서',
  },
  state: {
    'in-use': '사용 중',
    approved: '승인됨',
    proposed: '제안',
    partial: '진행 중',
    absent: '없음',
  },
  silent: '작업장이 응답하지 않습니다. 지금은 컴포넌트만 볼 수 있습니다.',
  minutes: '{n}분',
  measured: '{date} 측정',
  absent: '자료실에 없습니다.',
  unread: '지금은 이 연구를 읽을 수 없습니다.',
  back: '자료실로 돌아가기',
  test: '시험하기',
  sample: '견본입니다. 보기만 할 수 있습니다.',
  usedHere: '여기에 사용됨',
  use: '코드 복사',
  copied: '코드를 복사했습니다',
  byHand: '복사하지 못했습니다. 여기에서 복사하세요:',
  inWorkshop: '작업장에서 보기',
  searchScreen: '화면 검색…',
  noScreens: '그런 이름의 화면이 없습니다.',
  noScreen: '아직 어느 화면에서도 쓰이지 않습니다.',
};

const ptBr: LabLibraryWords = {
  phrase: 'O que já estudamos e as peças da casa.',
  keepReading: 'Continuar lendo',
  search: 'Buscar um estudo ou uma peça…',
  noMatch: 'Não há nada com esse nome na Biblioteca.',
  bazaar: 'Buscar no Bazar',
  kind: {
    study: 'Estudo',
    screen: 'Tela',
    component: 'Componente',
    template: 'Modelo',
  },
  col: {
    name: 'Nome',
    about: 'Do que trata',
    measured: 'Medido',
    listen: 'Ouvir',
    state: 'Estado',
    where: 'Onde é usado',
  },
  what: 'O que é',
  where: {
    platform: 'Plataforma',
    engine: 'Motor',
    document: 'Documento',
  },
  state: {
    'in-use': 'Em uso',
    approved: 'Aprovada',
    proposed: 'Proposta',
    partial: 'Pela metade',
    absent: 'Não existe',
  },
  silent: 'A oficina não responde: agora só dá para ver os componentes.',
  minutes: '{n} min',
  measured: 'medido em {date}',
  absent: 'Isso não está na Biblioteca.',
  unread: 'O estudo não pode ser lido agora.',
  back: 'Voltar à Biblioteca',
  test: 'Testar',
  sample: 'Amostra: é para olhar, não para usar.',
  usedHere: 'Usado aqui',
  use: 'Copiar o código',
  copied: 'Código copiado',
  byHand: 'Não foi possível copiar. Copie daqui:',
  inWorkshop: 'Ver na oficina',
  searchScreen: 'Buscar uma tela…',
  noScreens: 'Não há nenhuma tela com esse nome.',
  noScreen: 'Ainda não é usado em nenhuma tela.',
};

export const LAB_LIBRARY_UI: Readonly<Record<SupportedLocale, LabLibraryWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
