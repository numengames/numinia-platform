/**
 * Ficha (data sheet) i18n — labels for the universal third-level detail view.
 *
 * The ficha is the third level of Numinia's information architecture:
 * list → card → ficha. It represents any entity from the eight families.
 */

import type { SupportedLocale } from '@numinia/domain';

interface FichaUI {
  /** Crumbs and navigation */
  readonly back: string;
  readonly escHint: string;
  readonly fichaTab: string;
  readonly ficheroTab: string;
  readonly list: string;

  /** Header actions */
  readonly viewInRepo: string;
  readonly copyLink: string;
  readonly linkCopied: string;
  readonly proposeChange: string;

  /** Epistemic / pragmatic sections */
  readonly epistemicTitle: string;
  readonly epistemicHint: string;
  readonly pragmaticTitle: string;
  readonly pragmaticHint: string;
  readonly audienceLabel: string;
  readonly useWhen: string;
  readonly dontUseWhen: string;

  /** Evidence grades */
  readonly verified: string;
  readonly declared: string;
  readonly assumed: string;

  /** Data section */
  readonly dataTitle: string;
  readonly dataCommon: string;
  readonly dataOwn: string;

  /** Common data labels */
  readonly identifier: string;
  readonly alsoKnown: string;
  readonly version: string;
  readonly updated: string;
  readonly licence: string;
  readonly holder: string;
  readonly permission: string;
  readonly permissionVerified: string;
  readonly permissionPending: string;
  readonly authorship: string;
  readonly owner: string;
  readonly digitalSource: string;
  readonly digitalSourceHuman: string;
  readonly digitalSourceAiAssisted: string;
  readonly digitalSourceAiGenerated: string;

  /** File section */
  readonly fileTitle: string;
  readonly versionPinned: string;
  readonly fingerprint: string;
  readonly fileNote: string;

  /** Relations section */
  readonly relationsTitle: string;
  readonly relationsHint: string;

  /** Technical section */
  readonly techTitle: string;
  readonly techHint: string;
  readonly techTabProperties: string;
  readonly techTabForms: string;
  readonly techTabCode: string;
  readonly techTabHistory: string;
  readonly techTabAi: string;
  readonly collapsed: string;
  readonly expanded: string;
  readonly copy: string;
  readonly openCode: string;

  /** Empty states */
  readonly noRelations: string;
  readonly noEpistemic: string;
  readonly noPragmatic: string;
}

const es: FichaUI = {
  back: 'Volver',
  escHint: 'Esc también vuelve',
  fichaTab: 'Ficha',
  ficheroTab: 'Fichero',
  list: 'Lista',

  viewInRepo: 'Ver en el repositorio',
  copyLink: 'Copiar enlace',
  linkCopied: 'Enlace copiado',
  proposeChange: 'Proponer cambio',

  epistemicTitle: 'Qué aprendes de él',
  epistemicHint: 'epistémico · cada frase con su grado',
  pragmaticTitle: 'Qué puedes hacer con él',
  pragmaticHint: 'pragmático',
  audienceLabel: 'Para quién',
  useWhen: 'Úsalo cuando',
  dontUseWhen: 'No lo uses cuando',

  verified: 'comprobado',
  declared: 'declarado',
  assumed: 'supuesto',

  dataTitle: 'Datos',
  dataCommon: 'Comunes a todas las fichas',
  dataOwn: 'Propios de {type}',

  identifier: 'Identificador',
  alsoKnown: 'También llamado',
  version: 'Versión',
  updated: 'Actualizado',
  licence: 'Licencia',
  holder: 'Titular',
  permission: 'Permiso',
  permissionVerified: 'comprobado',
  permissionPending: 'pendiente de acreditar',
  authorship: 'Autoría',
  owner: 'Responsable',
  digitalSource: 'Cómo se hizo',
  digitalSourceHuman: 'persona',
  digitalSourceAiAssisted: 'con IA',
  digitalSourceAiGenerated: 'IA',

  fileTitle: 'Fichero',
  versionPinned: 'versión fijada',
  fingerprint: 'huella',
  fileNote:
    'La fuente de verdad. El enlace va a la versión que estás leyendo, no a la rama; la huella prueba que los bytes son esos.',

  relationsTitle: 'Relaciones',
  relationsHint: 'tarjetas de nivel 2',

  techTitle: 'Técnica y código',
  techHint: 'Propiedades · Formas y copias · Código · Historia · Para IA',
  techTabProperties: 'Propiedades',
  techTabForms: 'Formas y copias',
  techTabCode: 'Código',
  techTabHistory: 'Historia',
  techTabAi: 'Para IA',
  collapsed: 'plegado',
  expanded: 'abierto',
  copy: 'Copiar',
  openCode: 'Abrir el código',

  noRelations: 'Sin relaciones.',
  noEpistemic: 'Sin información epistémica.',
  noPragmatic: 'Sin información pragmática.',
};

const en: FichaUI = {
  back: 'Back',
  escHint: 'Esc also goes back',
  fichaTab: 'Sheet',
  ficheroTab: 'File',
  list: 'List',

  viewInRepo: 'View in repository',
  copyLink: 'Copy link',
  linkCopied: 'Link copied',
  proposeChange: 'Propose change',

  epistemicTitle: 'What you learn from it',
  epistemicHint: 'epistemic · each statement with its grade',
  pragmaticTitle: 'What you can do with it',
  pragmaticHint: 'pragmatic',
  audienceLabel: 'For whom',
  useWhen: 'Use when',
  dontUseWhen: "Don't use when",

  verified: 'verified',
  declared: 'declared',
  assumed: 'assumed',

  dataTitle: 'Data',
  dataCommon: 'Common to all sheets',
  dataOwn: 'Specific to {type}',

  identifier: 'Identifier',
  alsoKnown: 'Also known as',
  version: 'Version',
  updated: 'Updated',
  licence: 'Licence',
  holder: 'Holder',
  permission: 'Permission',
  permissionVerified: 'verified',
  permissionPending: 'pending verification',
  authorship: 'Authorship',
  owner: 'Owner',
  digitalSource: 'How it was made',
  digitalSourceHuman: 'human',
  digitalSourceAiAssisted: 'AI-assisted',
  digitalSourceAiGenerated: 'AI',

  fileTitle: 'File',
  versionPinned: 'pinned version',
  fingerprint: 'fingerprint',
  fileNote:
    'The source of truth. The link goes to the version you are reading, not the branch; the fingerprint proves the bytes are those.',

  relationsTitle: 'Relations',
  relationsHint: 'level 2 cards',

  techTitle: 'Technical & code',
  techHint: 'Properties · Forms & copies · Code · History · For AI',
  techTabProperties: 'Properties',
  techTabForms: 'Forms & copies',
  techTabCode: 'Code',
  techTabHistory: 'History',
  techTabAi: 'For AI',
  collapsed: 'collapsed',
  expanded: 'expanded',
  copy: 'Copy',
  openCode: 'Open code',

  noRelations: 'No relations.',
  noEpistemic: 'No epistemic information.',
  noPragmatic: 'No pragmatic information.',
};

const ja: FichaUI = {
  back: '戻る',
  escHint: 'Escでも戻れます',
  fichaTab: 'シート',
  ficheroTab: 'ファイル',
  list: 'リスト',

  viewInRepo: 'リポジトリで見る',
  copyLink: 'リンクをコピー',
  linkCopied: 'コピーしました',
  proposeChange: '変更を提案',

  epistemicTitle: 'これから学べること',
  epistemicHint: '認識論的・各文に程度付き',
  pragmaticTitle: 'これでできること',
  pragmaticHint: '実用的',
  audienceLabel: '対象者',
  useWhen: '使用する場合',
  dontUseWhen: '使用しない場合',

  verified: '確認済み',
  declared: '宣言済み',
  assumed: '推定',

  dataTitle: 'データ',
  dataCommon: '全シート共通',
  dataOwn: '{type}固有',

  identifier: '識別子',
  alsoKnown: '別名',
  version: 'バージョン',
  updated: '更新日',
  licence: 'ライセンス',
  holder: '権利者',
  permission: '許可',
  permissionVerified: '確認済み',
  permissionPending: '確認待ち',
  authorship: '著作',
  owner: '担当者',
  digitalSource: '作成方法',
  digitalSourceHuman: '人間',
  digitalSourceAiAssisted: 'AIアシスト',
  digitalSourceAiGenerated: 'AI',

  fileTitle: 'ファイル',
  versionPinned: '固定バージョン',
  fingerprint: 'フィンガープリント',
  fileNote:
    '真実の源。リンクはブランチではなく読んでいるバージョンへ；フィンガープリントがバイト列を証明します。',

  relationsTitle: '関係',
  relationsHint: 'レベル2カード',

  techTitle: '技術とコード',
  techHint: 'プロパティ・形式・コード・履歴・AI用',
  techTabProperties: 'プロパティ',
  techTabForms: '形式とコピー',
  techTabCode: 'コード',
  techTabHistory: '履歴',
  techTabAi: 'AI用',
  collapsed: '折り畳み',
  expanded: '展開',
  copy: 'コピー',
  openCode: 'コードを開く',

  noRelations: '関係なし。',
  noEpistemic: '認識論情報なし。',
  noPragmatic: '実用情報なし。',
};

const ko: FichaUI = {
  back: '돌아가기',
  escHint: 'Esc로도 돌아갈 수 있습니다',
  fichaTab: '시트',
  ficheroTab: '파일',
  list: '목록',

  viewInRepo: '저장소에서 보기',
  copyLink: '링크 복사',
  linkCopied: '복사됨',
  proposeChange: '변경 제안',

  epistemicTitle: '이것에서 배우는 것',
  epistemicHint: '인식론적 · 각 문장에 등급 포함',
  pragmaticTitle: '이것으로 할 수 있는 것',
  pragmaticHint: '실용적',
  audienceLabel: '대상',
  useWhen: '사용할 때',
  dontUseWhen: '사용하지 않을 때',

  verified: '확인됨',
  declared: '선언됨',
  assumed: '추정',

  dataTitle: '데이터',
  dataCommon: '모든 시트 공통',
  dataOwn: '{type} 고유',

  identifier: '식별자',
  alsoKnown: '다른 이름',
  version: '버전',
  updated: '업데이트',
  licence: '라이선스',
  holder: '권리자',
  permission: '허가',
  permissionVerified: '확인됨',
  permissionPending: '확인 대기',
  authorship: '저작',
  owner: '담당자',
  digitalSource: '제작 방법',
  digitalSourceHuman: '사람',
  digitalSourceAiAssisted: 'AI 보조',
  digitalSourceAiGenerated: 'AI',

  fileTitle: '파일',
  versionPinned: '고정 버전',
  fingerprint: '지문',
  fileNote:
    '진실의 원천입니다. 링크는 브랜치가 아닌 읽고 있는 버전으로 연결됩니다; 지문이 바이트를 증명합니다.',

  relationsTitle: '관계',
  relationsHint: '레벨 2 카드',

  techTitle: '기술 및 코드',
  techHint: '속성 · 형식 · 코드 · 기록 · AI용',
  techTabProperties: '속성',
  techTabForms: '형식 및 사본',
  techTabCode: '코드',
  techTabHistory: '기록',
  techTabAi: 'AI용',
  collapsed: '접힘',
  expanded: '펼침',
  copy: '복사',
  openCode: '코드 열기',

  noRelations: '관계 없음.',
  noEpistemic: '인식론 정보 없음.',
  noPragmatic: '실용 정보 없음.',
};

const ptBr: FichaUI = {
  back: 'Voltar',
  escHint: 'Esc também volta',
  fichaTab: 'Ficha',
  ficheroTab: 'Arquivo',
  list: 'Lista',

  viewInRepo: 'Ver no repositório',
  copyLink: 'Copiar link',
  linkCopied: 'Link copiado',
  proposeChange: 'Propor alteração',

  epistemicTitle: 'O que você aprende',
  epistemicHint: 'epistêmico · cada frase com seu grau',
  pragmaticTitle: 'O que você pode fazer',
  pragmaticHint: 'pragmático',
  audienceLabel: 'Para quem',
  useWhen: 'Use quando',
  dontUseWhen: 'Não use quando',

  verified: 'verificado',
  declared: 'declarado',
  assumed: 'presumido',

  dataTitle: 'Dados',
  dataCommon: 'Comuns a todas as fichas',
  dataOwn: 'Específicos de {type}',

  identifier: 'Identificador',
  alsoKnown: 'Também conhecido como',
  version: 'Versão',
  updated: 'Atualizado',
  licence: 'Licença',
  holder: 'Titular',
  permission: 'Permissão',
  permissionVerified: 'verificado',
  permissionPending: 'pendente de verificação',
  authorship: 'Autoria',
  owner: 'Responsável',
  digitalSource: 'Como foi feito',
  digitalSourceHuman: 'humano',
  digitalSourceAiAssisted: 'assistido por IA',
  digitalSourceAiGenerated: 'IA',

  fileTitle: 'Arquivo',
  versionPinned: 'versão fixada',
  fingerprint: 'impressão digital',
  fileNote:
    'A fonte da verdade. O link vai para a versão que você está lendo, não para o branch; a impressão digital prova que os bytes são esses.',

  relationsTitle: 'Relações',
  relationsHint: 'cartões de nível 2',

  techTitle: 'Técnica e código',
  techHint: 'Propriedades · Formas · Código · Histórico · Para IA',
  techTabProperties: 'Propriedades',
  techTabForms: 'Formas e cópias',
  techTabCode: 'Código',
  techTabHistory: 'Histórico',
  techTabAi: 'Para IA',
  collapsed: 'recolhido',
  expanded: 'expandido',
  copy: 'Copiar',
  openCode: 'Abrir código',

  noRelations: 'Sem relações.',
  noEpistemic: 'Sem informação epistêmica.',
  noPragmatic: 'Sem informação pragmática.',
};

export const FICHA_UI: Record<SupportedLocale, FichaUI> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};

/** Fill a template string with values: 'Propios de {type}' → 'Propios de Componente'. */
export function fillFicha(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);
}
