/**
 * The assets room's editing words (v0.89.0, aqui lo que deberia es poder
 * editar los assets, eliminarlos o anadir), in the five locales. Every
 * change happens in GitHub's own editor on the public data repo; the room
 * only opens the right page. `{name}` and `{id}` are filled in.
 *
 * Labels for the third-level detail view.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface AdminAssetsMessages {
  /** The one primary action: opens the list of kinds. */
  readonly add: string;
  /** Under Anadir: what happens after the upload. */
  readonly addHint: string;
  /** The table's last column. */
  readonly actions: string;
  readonly edit: string;
  readonly remove: string;
  /** Title of Editar: {name}, {id}. */
  readonly editTitle: string;
  /** Title of Eliminar: {name}, {id}. */
  readonly removeTitle: string;
  /** The one line on when a change shows. */
  readonly publishNote: string;
  /** Read after a link: it opens GitHub in a new tab. */
  readonly opensGithub: string;
  /** Under the table: what Editar and Eliminar open, and what to do there. */
  readonly rowsHint: string;
}

/** Labels for the asset ficha (level 3 detail view). */
export interface AssetFichaMessages {
  readonly back: string;
  readonly escHint: string;
  readonly identifier: string;
  readonly format: string;
  readonly family: string;
  readonly category: string;
  readonly storage: string;
  readonly created: string;
  readonly size: string;
  readonly fingerprint: string;
  readonly licence: string;
  readonly holder: string;
  readonly permission: string;
  readonly permissionVerified: string;
  readonly permissionPending: string;
  readonly data: string;
  readonly download: string;
  readonly copyLink: string;
  readonly linkCopied: string;
  readonly previewLabel: string;
  readonly noPreview: string;
  readonly worldFileNote: string;
  readonly noBinaryLocal: string;
  readonly version: string;
  readonly collection: string;
  readonly file: string;
}

/** Family labels for assets. */
export interface AssetFamilyMessages {
  readonly objects: string;
  readonly mediaDocuments: string;
  readonly places: string;
}

export const ADMIN_ASSETS_MESSAGES: Readonly<Record<SupportedLocale, AdminAssetsMessages>> = {
  es: {
    add: 'Anadir',
    addHint:
      'Elige su tipo: GitHub abre la carpeta para subir el archivo. Despues anade su ficha al catalogo de ese tipo con Editar.',
    actions: 'Acciones',
    edit: 'Editar',
    remove: 'Eliminar',
    editTitle: 'Editar {name} en el catalogo, en GitHub (busca {id})',
    removeTitle: 'Eliminar {name}: en el editor de GitHub quita su bloque ({id}) del catalogo',
    publishNote:
      'Los cambios se hacen en GitHub y llegan al Bazar cuando la web se vuelve a publicar.',
    opensGithub: '(abre GitHub en otra pestana)',
    rowsHint:
      'Editar y Eliminar abren el catalogo de su tipo en GitHub: busca el id y cambia o quita su bloque; GitHub te pide confirmar.',
  },
  en: {
    add: 'Add',
    addHint:
      'Pick its kind: GitHub opens the folder to upload the file. Then add its entry to that kind catalogue with Edit.',
    actions: 'Actions',
    edit: 'Edit',
    remove: 'Delete',
    editTitle: 'Edit {name} in the catalogue, on GitHub (look for {id})',
    removeTitle: 'Delete {name}: in GitHub editor, remove its block ({id}) from the catalogue',
    publishNote:
      'Changes are made on GitHub and reach the Bazaar when the site is published again.',
    opensGithub: '(opens GitHub in a new tab)',
    rowsHint:
      'Edit and Delete open its kind catalogue on GitHub: find the id and change or remove its block; GitHub asks you to confirm.',
  },
  ja: {
    add: '追加',
    addHint:
      '種類を選ぶと、GitHub がファイルをアップロードするフォルダを開きます。その後「編集」でその種類のカタログに項目を追加してください。',
    actions: '操作',
    edit: '編集',
    remove: '削除',
    editTitle: 'GitHub のカタログで「{name}」を編集({id} を探す)',
    removeTitle: '「{name}」を削除:GitHub のエディタでカタログからそのブロック({id})を消す',
    publishNote: '変更は GitHub で行い、サイトが再公開されるとバザールに反映されます。',
    opensGithub: '(GitHub を新しいタブで開く)',
    rowsHint:
      '「編集」と「削除」は GitHub でその種類のカタログを開きます。id を探してブロックを変更または削除してください。GitHub が確認を求めます。',
  },
  ko: {
    add: '추가',
    addHint:
      '종류를 고르면 GitHub가 파일을 올릴 폴더를 엽니다. 그다음 편집으로 그 종류의 카탈로그에 항목을 추가하세요.',
    actions: '작업',
    edit: '편집',
    remove: '삭제',
    editTitle: 'GitHub 카탈로그에서 {name} 편집 ({id} 찾기)',
    removeTitle: '{name} 삭제: GitHub 편집기에서 카탈로그의 해당 블록({id})을 지우세요',
    publishNote: '변경은 GitHub에서 이루어지며, 사이트를 다시 게시하면 바자에 반영됩니다.',
    opensGithub: '(새 탭에서 GitHub 열기)',
    rowsHint:
      '편집과 삭제는 GitHub에서 그 종류의 카탈로그를 엽니다. id를 찾아 블록을 바꾸거나 지우세요. GitHub가 확인을 요청합니다.',
  },
  'pt-br': {
    add: 'Adicionar',
    addHint:
      'Escolha o tipo: o GitHub abre a pasta para enviar o arquivo. Depois adicione a ficha ao catalogo desse tipo com Editar.',
    actions: 'Acoes',
    edit: 'Editar',
    remove: 'Excluir',
    editTitle: 'Editar {name} no catalogo, no GitHub (procure {id})',
    removeTitle: 'Excluir {name}: no editor do GitHub, remova o bloco ({id}) do catalogo',
    publishNote:
      'As mudancas sao feitas no GitHub e chegam ao Bazar quando o site e publicado de novo.',
    opensGithub: '(abre o GitHub em outra aba)',
    rowsHint:
      'Editar e Excluir abrem o catalogo do tipo no GitHub: procure o id e altere ou remova o bloco; o GitHub pede confirmacao.',
  },
};

export const ASSET_FICHA_MESSAGES: Readonly<Record<SupportedLocale, AssetFichaMessages>> = {
  es: {
    back: 'Volver',
    escHint: 'Esc también vuelve',
    identifier: 'Identificador',
    format: 'Formato',
    family: 'Familia',
    category: 'Categoria',
    storage: 'Almacenamiento',
    created: 'Creado',
    size: 'Tamano',
    fingerprint: 'Huella',
    licence: 'Licencia',
    holder: 'Titular',
    permission: 'Permiso',
    permissionVerified: 'comprobado',
    permissionPending: 'pendiente de acreditar',
    data: 'Datos',
    download: 'Descargar',
    copyLink: 'Copiar enlace',
    linkCopied: 'Enlace copiado',
    previewLabel: 'Vista previa',
    noPreview: 'Sin vista previa disponible',
    worldFileNote: 'Archivo de mundo Hyperfy (.hyp) — abre con el motor del juego.',
    noBinaryLocal: 'El archivo no esta disponible en local.',
    version: 'Version',
    collection: 'Coleccion',
    file: 'Fichero',
  },
  en: {
    back: 'Back',
    escHint: 'Esc also goes back',
    identifier: 'Identifier',
    format: 'Format',
    family: 'Family',
    category: 'Category',
    storage: 'Storage',
    created: 'Created',
    size: 'Size',
    fingerprint: 'Fingerprint',
    licence: 'Licence',
    holder: 'Holder',
    permission: 'Permission',
    permissionVerified: 'verified',
    permissionPending: 'pending verification',
    data: 'Data',
    download: 'Download',
    copyLink: 'Copy link',
    linkCopied: 'Link copied',
    previewLabel: 'Preview',
    noPreview: 'No preview available',
    worldFileNote: 'Hyperfy world file (.hyp) — open with the game engine.',
    noBinaryLocal: 'The file is not available locally.',
    version: 'Version',
    collection: 'Collection',
    file: 'File',
  },
  ja: {
    back: '戻る',
    escHint: 'Escでも戻れます',
    identifier: '識別子',
    format: 'フォーマット',
    family: 'ファミリー',
    category: 'カテゴリ',
    storage: 'ストレージ',
    created: '作成日',
    size: 'サイズ',
    fingerprint: 'フィンガープリント',
    licence: 'ライセンス',
    holder: '権利者',
    permission: '許可',
    permissionVerified: '確認済み',
    permissionPending: '確認待ち',
    data: 'データ',
    download: 'ダウンロード',
    copyLink: 'リンクをコピー',
    linkCopied: 'コピーしました',
    previewLabel: 'プレビュー',
    noPreview: 'プレビューなし',
    worldFileNote: 'Hyperfyワールドファイル(.hyp) — ゲームエンジンで開きます。',
    noBinaryLocal: 'ファイルはローカルで利用できません。',
    version: 'バージョン',
    collection: 'コレクション',
    file: 'ファイル',
  },
  ko: {
    back: '돌아가기',
    escHint: 'Esc로도 돌아갈 수 있습니다',
    identifier: '식별자',
    format: '형식',
    family: '패밀리',
    category: '카테고리',
    storage: '저장소',
    created: '생성일',
    size: '크기',
    fingerprint: '지문',
    licence: '라이선스',
    holder: '권리자',
    permission: '허가',
    permissionVerified: '확인됨',
    permissionPending: '확인 대기',
    data: '데이터',
    download: '다운로드',
    copyLink: '링크 복사',
    linkCopied: '복사됨',
    previewLabel: '미리보기',
    noPreview: '미리보기 없음',
    worldFileNote: 'Hyperfy 월드 파일(.hyp) — 게임 엔진으로 열어주세요.',
    noBinaryLocal: '파일을 로컬에서 사용할 수 없습니다.',
    version: '버전',
    collection: '컬렉션',
    file: '파일',
  },
  'pt-br': {
    back: 'Voltar',
    escHint: 'Esc tambem volta',
    identifier: 'Identificador',
    format: 'Formato',
    family: 'Familia',
    category: 'Categoria',
    storage: 'Armazenamento',
    created: 'Criado',
    size: 'Tamanho',
    fingerprint: 'Impressao digital',
    licence: 'Licenca',
    holder: 'Titular',
    permission: 'Permissao',
    permissionVerified: 'verificado',
    permissionPending: 'pendente de verificacao',
    data: 'Dados',
    download: 'Baixar',
    copyLink: 'Copiar link',
    linkCopied: 'Link copiado',
    previewLabel: 'Pre-visualizacao',
    noPreview: 'Sem pre-visualizacao disponivel',
    worldFileNote: 'Arquivo de mundo Hyperfy (.hyp) — abra com o motor do jogo.',
    noBinaryLocal: 'O arquivo nao esta disponivel localmente.',
    version: 'Versao',
    collection: 'Colecao',
    file: 'Arquivo',
  },
};

export const ASSET_FAMILY_MESSAGES: Readonly<Record<SupportedLocale, AssetFamilyMessages>> = {
  es: {
    objects: 'Objetos',
    mediaDocuments: 'Medios y documentos',
    places: 'Lugares',
  },
  en: {
    objects: 'Objects',
    mediaDocuments: 'Media & Documents',
    places: 'Places',
  },
  ja: {
    objects: 'オブジェクト',
    mediaDocuments: 'メディアとドキュメント',
    places: '場所',
  },
  ko: {
    objects: '오브젝트',
    mediaDocuments: '미디어와 문서',
    places: '장소',
  },
  'pt-br': {
    objects: 'Objetos',
    mediaDocuments: 'Midias e Documentos',
    places: 'Lugares',
  },
};
