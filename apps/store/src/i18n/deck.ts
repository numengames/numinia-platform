import type { SupportedLocale } from '@numinia/domain';

/** The words a deck card says around its own data. `{…}` marks what the card fills in. */
export interface DeckWords {
  readonly turn: string;
  readonly turnBack: string;
  readonly front: string;
  readonly back: string;
  readonly type: string;
  readonly open: string;
  readonly openFrom: string;
  readonly number: string;
  readonly community: string;
  readonly progress: string;
  readonly note: string;
  readonly notes: string;
  readonly whatIs: string;
  readonly openPage: string;
  /** Text alternative of each drawing, keyed like `ARTE`. */
  readonly art: Readonly<Record<string, string>>;
}

export const DECK_UI: Record<SupportedLocale, DeckWords> = {
  es: {
    turn: 'Girar',
    turnBack: 'Volver al anverso',
    front: 'Anverso: {name}',
    back: 'Reverso: {name}',
    type: 'Tipo: {kind}',
    open: '{name}: abrir la ficha',
    openFrom: '{title}: abrir la ficha de {name}',
    number: 'Número de colección: {n}',
    community: 'Comunidad',
    progress: '{label}: {current} de {total}',
    note: 'Nota',
    notes: 'Notas',
    whatIs: 'Qué es',
    openPage: 'Abrir',
    art: {
      islas: 'Islas flotantes unidas por puentes',
      astrolabio: 'Detalle del astrolabio del puerto',
      ruta: 'Camino de montaña hacia un faro con una bandera',
      diario: 'Diario abierto con anotaciones',
      retrato: 'Silueta de una persona ante un sol',
      sello: 'Sello de miembro con una estrella',
      linterna: 'Linterna de cobre con una llama',
      plano: 'Plano de montaje con piezas separadas',
      onda: 'Onda de sonido de una grabación',
      carrete: 'Dos carretes de cinta',
    },
  },
  en: {
    turn: 'Flip',
    turnBack: 'Back to the front',
    front: 'Front: {name}',
    back: 'Back: {name}',
    type: 'Type: {kind}',
    open: '{name}: open details',
    openFrom: '{title}: open details for {name}',
    number: 'Collection number: {n}',
    community: 'Community',
    progress: '{label}: {current} of {total}',
    note: 'Note',
    notes: 'Notes',
    whatIs: 'What it is',
    openPage: 'Open',
    art: {
      islas: 'Floating islands joined by bridges',
      astrolabio: 'Detail of the harbour astrolabe',
      ruta: 'Mountain path to a lighthouse with a flag',
      diario: 'Open journal with notes',
      retrato: 'Silhouette of a person against a sun',
      sello: 'Member seal with a star',
      linterna: 'Copper lantern with a flame',
      plano: 'Assembly plan with separate parts',
      onda: 'Sound wave of a recording',
      carrete: 'Two tape reels',
    },
  },
  ja: {
    turn: '裏返す',
    turnBack: '表面に戻る',
    front: '表面: {name}',
    back: '裏面: {name}',
    type: '種類: {kind}',
    open: '{name}：詳細を開く',
    openFrom: '{title}：{name}の詳細を開く',
    number: 'コレクション番号: {n}',
    community: 'コミュニティ',
    progress: '{label}: {total}中{current}',
    note: 'メモ',
    notes: 'メモ',
    whatIs: '内容',
    openPage: '開く',
    art: {
      islas: '橋でつながった浮島',
      astrolabio: '港のアストロラーベの細部',
      ruta: '旗の立つ灯台へ続く山道',
      diario: '書き込みのある開いた日記',
      retrato: '太陽を背にした人物のシルエット',
      sello: '星の付いたメンバーの印章',
      linterna: '炎がともる銅のランタン',
      plano: '部品を分解して示した組立図',
      onda: '録音の音声波形',
      carrete: '二つのテープリール',
    },
  },
  ko: {
    turn: '뒤집기',
    turnBack: '앞면으로 돌아가기',
    front: '앞면: {name}',
    back: '뒷면: {name}',
    type: '유형: {kind}',
    open: '{name}: 상세 정보 열기',
    openFrom: '{title}: {name} 상세 정보 열기',
    number: '수집 번호: {n}',
    community: '커뮤니티',
    progress: '{label}: {total} 중 {current}',
    note: '메모',
    notes: '메모',
    whatIs: '구분',
    openPage: '열기',
    art: {
      islas: '다리로 이어진 떠 있는 섬들',
      astrolabio: '항구 아스트롤라베의 세부',
      ruta: '깃발 달린 등대로 가는 산길',
      diario: '메모가 적힌 펼친 일기장',
      retrato: '태양 앞에 선 사람의 실루엣',
      sello: '별이 있는 회원 인장',
      linterna: '불꽃이 있는 구리 랜턴',
      plano: '부품을 분리해 그린 조립도',
      onda: '녹음의 음파',
      carrete: '테이프 릴 두 개',
    },
  },
  'pt-br': {
    turn: 'Virar',
    turnBack: 'Voltar à frente',
    front: 'Frente: {name}',
    back: 'Verso: {name}',
    type: 'Categoria: {kind}',
    open: '{name}: abrir os detalhes',
    openFrom: '{title}: abrir os detalhes de {name}',
    number: 'Número na coleção: {n}',
    community: 'Comunidade',
    progress: '{label}: {current} de um total de {total}',
    note: 'Observação',
    notes: 'Observações',
    whatIs: 'O que é',
    openPage: 'Abrir',
    art: {
      islas: 'Ilhas flutuantes ligadas por pontes',
      astrolabio: 'Detalhe do astrolábio do porto',
      ruta: 'Trilha de montanha até um farol com uma bandeira',
      diario: 'Diário aberto com anotações',
      retrato: 'Silhueta de uma pessoa diante de um sol',
      sello: 'Selo de membro com uma estrela',
      linterna: 'Lanterna de cobre com uma chama',
      plano: 'Planta de montagem com peças separadas',
      onda: 'Onda sonora de uma gravação',
      carrete: 'Dois carretéis de fita',
    },
  },
};
