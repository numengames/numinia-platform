/** Words around the legal texts. The texts themselves are never written here. */
import type { SupportedLocale } from '@numinia/domain';

export interface LegalPageWords {
  readonly name: string;
  readonly phrase: string;
  readonly kind: string;
  readonly choiceKind: string;
  readonly version: string;
  readonly read: string;
  readonly notice: string;
  readonly privacy: string;
  readonly cookies: string;
  readonly terms: string;
  readonly noticeLine: string;
  readonly privacyLine: string;
  readonly cookiesLine: string;
  readonly termsLine: string;
  readonly yours: string;
  readonly yoursLine: string;
  readonly change: string;
  readonly needed: string;
  readonly neededLine: string;
  readonly measure: string;
  readonly measureLine: string;
  readonly chosen: string;
  readonly choose: string;
  readonly back: string;
  readonly write: string;
  readonly older: string;
}

export const LEGAL_PAGE_UI: Readonly<Record<SupportedLocale, LegalPageWords>> = {
  es: {
    name: 'Términos y políticas',
    phrase: 'Las reglas del sitio y tus datos.',
    kind: 'Texto legal',
    choiceKind: 'Tu elección',
    version: 'Versión',
    read: 'Leer o escuchar',
    notice: 'Aviso legal',
    privacy: 'Privacidad',
    cookies: 'Cookies',
    terms: 'Términos',
    noticeLine: 'Quién publica el sitio.',
    privacyLine: 'Qué se hace con tus datos.',
    cookiesLine: 'Qué guarda cada sitio.',
    termsLine: 'Para empresas que piden un servicio.',
    yours: 'Tus cookies',
    yoursLine: 'Qué dejas que se guarde.',
    change: 'Cambiar',
    needed: 'Solo lo necesario',
    neededLine: 'Para que la web funcione.',
    measure: 'También medir',
    measureLine: 'Nos ayuda a mejorar.',
    chosen: 'Elegida',
    choose: 'Elegir',
    back: 'Volver',
    write: 'Escribir sobre tus datos',
    older: 'Versiones anteriores',
  },
  en: {
    name: 'Terms and policies',
    phrase: 'The site’s rules and your data.',
    kind: 'Legal text',
    choiceKind: 'Your choice',
    version: 'Version',
    read: 'Read or listen',
    notice: 'Legal notice',
    privacy: 'Privacy',
    cookies: 'Cookies',
    terms: 'Terms',
    noticeLine: 'Who publishes the site.',
    privacyLine: 'What is done with your data.',
    cookiesLine: 'What each site keeps.',
    termsLine: 'For companies asking for a service.',
    yours: 'Your cookies',
    yoursLine: 'What you let be stored.',
    change: 'Change',
    needed: 'Only what is needed',
    neededLine: 'So the site works.',
    measure: 'Measurement too',
    measureLine: 'It helps us improve.',
    chosen: 'Chosen',
    choose: 'Choose',
    back: 'Back',
    write: 'Write about your data',
    older: 'Earlier versions',
  },
  ja: {
    name: '規約とポリシー',
    phrase: 'サイトのルールとあなたのデータ。',
    kind: '法的文書',
    choiceKind: 'あなたの選択',
    version: 'バージョン',
    read: '読む・聞く',
    notice: '法的通知',
    privacy: 'プライバシー',
    cookies: 'クッキー',
    terms: '利用規約',
    noticeLine: 'サイトの運営者。',
    privacyLine: 'データの扱い。',
    cookiesLine: '各サイトの保存内容。',
    termsLine: 'サービスを依頼する企業向け。',
    yours: 'あなたのクッキー',
    yoursLine: '保存を許可する内容。',
    change: '変更',
    needed: '必要なもののみ',
    neededLine: 'サイトを動かすため。',
    measure: '計測も許可',
    measureLine: '改善に役立ちます。',
    chosen: '選択中',
    choose: '選ぶ',
    back: '戻る',
    write: 'データについて問い合わせる',
    older: '過去の版',
  },
  ko: {
    name: '약관 및 정책',
    phrase: '사이트 규칙과 내 데이터.',
    kind: '법률 문서',
    choiceKind: '내 선택',
    version: '버전',
    read: '읽기 또는 듣기',
    notice: '법적 고지',
    privacy: '개인정보',
    cookies: '쿠키',
    terms: '이용약관',
    noticeLine: '사이트 운영자.',
    privacyLine: '데이터 처리 방식.',
    cookiesLine: '각 사이트가 저장하는 것.',
    termsLine: '서비스를 요청하는 기업용.',
    yours: '내 쿠키',
    yoursLine: '저장을 허용하는 것.',
    change: '변경',
    needed: '필수 항목만',
    neededLine: '사이트가 작동하도록.',
    measure: '측정도 허용',
    measureLine: '개선에 도움이 됩니다.',
    chosen: '선택됨',
    choose: '선택',
    back: '뒤로',
    write: '내 데이터에 대해 문의',
    older: '이전 버전',
  },
  'pt-br': {
    name: 'Termos e políticas',
    phrase: 'As regras do site e seus dados.',
    kind: 'Texto legal',
    choiceKind: 'Sua escolha',
    version: 'Versão',
    read: 'Ler ou ouvir',
    notice: 'Aviso legal',
    privacy: 'Privacidade',
    cookies: 'Cookies',
    terms: 'Termos',
    noticeLine: 'Quem publica o site.',
    privacyLine: 'O que se faz com seus dados.',
    cookiesLine: 'O que cada site guarda.',
    termsLine: 'Para empresas que pedem um serviço.',
    yours: 'Seus cookies',
    yoursLine: 'O que você deixa guardar.',
    change: 'Mudar',
    needed: 'Só o necessário',
    neededLine: 'Para o site funcionar.',
    measure: 'Medir também',
    measureLine: 'Ajuda a melhorar.',
    chosen: 'Escolhida',
    choose: 'Escolher',
    back: 'Voltar',
    write: 'Escrever sobre seus dados',
    older: 'Versões anteriores',
  },
};
