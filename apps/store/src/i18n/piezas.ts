/** Visible texts of the shared pieces (components/piezas), in the five UI languages. */
import type { SupportedLocale } from '@numinia/domain';

export interface PiezasWords {
  readonly back: string;
  readonly contents: string;
  readonly previous: string;
  readonly next: string;
  readonly pager: string;
  readonly details: string;
  readonly share: string;
  readonly copied: string;
  readonly soon: string;
  readonly signIn: string;
  readonly record: string;
  readonly stop: string;
  readonly listen: string;
  readonly converse: string;
  readonly speakOrType: string;
  readonly hearing: string;
  readonly understood: string;
  readonly ok: string;
  readonly fix: string;
  readonly remove: string;
  readonly missing: string;
  readonly answer: string;
  readonly later: string;
  readonly cancel: string;
  readonly goBack: string;
  readonly noBalance: string;
  readonly addBalance: string;
  /** What a settings card is. */
  readonly setting: string;
}

export const PIEZAS_UI: Readonly<Record<SupportedLocale, PiezasWords>> = {
  es: {
    back: 'Volver',
    contents: 'Índice',
    previous: 'Anterior',
    next: 'Siguiente',
    pager: 'Anterior y siguiente',
    details: 'Ver datos e historia',
    share: 'Compartir',
    copied: 'Enlace copiado',
    soon: 'Próximamente',
    signIn: 'Entrar',
    record: 'Grabar',
    stop: 'Parar',
    listen: 'Escuchar',
    converse: 'Conversar',
    speakOrType: 'Escribe o habla',
    hearing: 'Te escucho…',
    understood: 'He entendido esto',
    ok: 'Vale',
    fix: 'Corregir',
    remove: 'Quitar',
    missing: 'Me falta saber',
    answer: 'Contestar',
    later: 'Lo pongo luego',
    cancel: 'Cancelar',
    goBack: 'Atrás',
    noBalance: 'Ahora no puedo ayudarte a rellenarlo: no queda saldo.',
    addBalance: 'Añadir saldo',
    setting: 'Ajuste',
  },
  en: {
    back: 'Back',
    contents: 'Contents',
    previous: 'Previous',
    next: 'Next',
    pager: 'Previous and next',
    details: 'See details and history',
    share: 'Share',
    copied: 'Link copied',
    soon: 'Coming soon',
    signIn: 'Sign in',
    record: 'Record',
    stop: 'Stop',
    listen: 'Listen',
    converse: 'Converse',
    speakOrType: 'Type or speak',
    hearing: 'Listening…',
    understood: 'This is what I got',
    ok: 'OK',
    fix: 'Fix',
    remove: 'Remove',
    missing: 'Still missing',
    answer: 'Answer',
    later: 'I will add it later',
    cancel: 'Cancel',
    goBack: 'Back',
    noBalance: 'I cannot help you fill this in right now: there is no balance left.',
    addBalance: 'Add balance',
    setting: 'Setting',
  },
  'pt-br': {
    back: 'Voltar',
    contents: 'Índice',
    previous: 'Anterior',
    next: 'Próximo',
    pager: 'Anterior e próximo',
    details: 'Ver dados e histórico',
    share: 'Compartilhar',
    copied: 'Link copiado',
    soon: 'Em breve',
    signIn: 'Entrar',
    record: 'Gravar',
    stop: 'Parar',
    listen: 'Ouvir',
    converse: 'Conversar',
    speakOrType: 'Escreva ou fale',
    hearing: 'Estou ouvindo…',
    understood: 'Foi isto que entendi',
    ok: 'Certo',
    fix: 'Corrigir',
    remove: 'Remover',
    missing: 'Falta saber',
    answer: 'Responder',
    later: 'Coloco depois',
    cancel: 'Cancelar',
    goBack: 'Voltar',
    noBalance: 'Agora não posso ajudar a preencher: não há saldo.',
    addBalance: 'Adicionar saldo',
    setting: 'Ajuste',
  },
  ja: {
    back: '戻る',
    contents: '目次',
    previous: '前へ',
    next: '次へ',
    pager: '前後の移動',
    details: 'データと履歴を見る',
    share: '共有',
    copied: 'リンクをコピーしました',
    soon: '近日公開',
    signIn: 'ログイン',
    record: '録音',
    stop: '停止',
    listen: '聴く',
    converse: '会話する',
    speakOrType: '入力するか話してください',
    hearing: '聞いています…',
    understood: '聞き取った内容',
    ok: 'OK',
    fix: '修正',
    remove: '削除',
    missing: 'まだ足りない情報',
    answer: '答える',
    later: 'あとで入力する',
    cancel: 'キャンセル',
    goBack: '戻る',
    noBalance: '残高がないため、今は入力をお手伝いできません。',
    addBalance: '残高を追加',
    setting: '設定',
  },
  ko: {
    back: '뒤로',
    contents: '목차',
    previous: '이전',
    next: '다음',
    pager: '이전 및 다음',
    details: '정보와 기록 보기',
    share: '공유',
    copied: '링크를 복사했습니다',
    soon: '곧 제공 예정',
    signIn: '로그인',
    record: '녹음',
    stop: '중지',
    listen: '듣기',
    converse: '대화하기',
    speakOrType: '입력하거나 말하세요',
    hearing: '듣고 있어요…',
    understood: '이렇게 이해했어요',
    ok: '좋아요',
    fix: '수정',
    remove: '삭제',
    missing: '아직 필요한 정보',
    answer: '답하기',
    later: '나중에 입력',
    cancel: '취소',
    goBack: '뒤로',
    noBalance: '잔액이 없어 지금은 입력을 도와드릴 수 없습니다.',
    addBalance: '잔액 추가',
    setting: '설정',
  },
};
