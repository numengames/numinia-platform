/** The words of your settings page (`/lap/settings/`): a list of sections that open in place. */
import type { SupportedLocale } from '@numinia/domain';

interface Named {
  readonly name: string;
  readonly line: string;
}

export interface PersonalSettingsWords {
  /** At most 11 words. */
  readonly phrase: string;
  readonly forYou: string;
  readonly yourAccount: string;
  readonly sheet: Named;
  readonly look: Named;
  readonly language: Named;
  readonly sessions: Named;
  readonly data: Named;
  readonly erase: Named;
  readonly modeSystem: Named;
  readonly modeDay: Named;
  readonly modeNight: Named;
  readonly choose: string;
  readonly chosen: string;
  readonly orbLabel: string;
  readonly orbOpen: string;
  readonly doorTitle: string;
  readonly doorPhrase: string;
}

export const PERSONAL_SETTINGS_UI: Readonly<Record<SupportedLocale, PersonalSettingsWords>> = {
  es: {
    phrase: 'Decide cómo usas Numinia.',
    forYou: 'Para ti',
    yourAccount: 'Tu cuenta',
    sheet: { name: 'Tu ficha', line: 'Nombre, retrato y qué enseñas. Se edita allí.' },
    look: { name: 'Aspecto', line: 'Día o noche.' },
    language: { name: 'Idioma', line: 'En qué idioma lees Numinia.' },
    sessions: { name: 'Sesiones', line: 'Dónde tienes la cuenta abierta.' },
    data: { name: 'Tus datos', line: 'Qué se guarda de ti y cómo llevártelo.' },
    erase: { name: 'Borrar la cuenta', line: 'Pide confirmación.' },
    modeSystem: { name: 'Como tu sistema', line: 'Cambia solo.' },
    modeDay: { name: 'Día', line: 'Fondo claro.' },
    modeNight: { name: 'Noche', line: 'Fondo oscuro.' },
    choose: 'Elegir',
    chosen: 'Elegida',
    orbLabel: 'Descubre un ajuste',
    orbOpen: 'Abrir este ajuste',
    doorTitle: 'Acceso',
    doorPhrase: 'Entra en tu cuenta para abrir «Ajustes».',
  },
  en: {
    phrase: 'Choose how you use Numinia.',
    forYou: 'For you',
    yourAccount: 'Your account',
    sheet: { name: 'Your sheet', line: 'Name, portrait and what you show. Edited there.' },
    look: { name: 'Appearance', line: 'Day or night.' },
    language: { name: 'Language', line: 'The language you read Numinia in.' },
    sessions: { name: 'Sessions', line: 'Where your account is open.' },
    data: { name: 'Your data', line: 'What is kept about you and how to take it.' },
    erase: { name: 'Delete the account', line: 'Asks for confirmation.' },
    modeSystem: { name: 'Like your system', line: 'Changes by itself.' },
    modeDay: { name: 'Day', line: 'Light background.' },
    modeNight: { name: 'Night', line: 'Dark background.' },
    choose: 'Choose',
    chosen: 'Chosen',
    orbLabel: 'Discover a setting',
    orbOpen: 'Open this setting',
    doorTitle: 'Access',
    doorPhrase: 'Sign in to your account to open “Settings”.',
  },
  ja: {
    phrase: 'Numiniaの使い方を決めましょう。',
    forYou: 'あなた向け',
    yourAccount: 'アカウント',
    sheet: { name: 'プロフィール', line: '名前、肖像、公開内容。そちらで編集します。' },
    look: { name: '外観', line: '昼か夜か。' },
    language: { name: '言語', line: 'Numiniaを読む言語。' },
    sessions: { name: 'セッション', line: 'アカウントを開いている場所。' },
    data: { name: 'あなたのデータ', line: '保存される内容と持ち出し方。' },
    erase: { name: 'アカウントの削除', line: '確認が必要です。' },
    modeSystem: { name: 'システムに合わせる', line: '自動で切り替わります。' },
    modeDay: { name: '昼', line: '明るい背景。' },
    modeNight: { name: '夜', line: '暗い背景。' },
    choose: '選ぶ',
    chosen: '選択中',
    orbLabel: '設定を見つける',
    orbOpen: 'この設定を開く',
    doorTitle: 'アクセス',
    doorPhrase: '「設定」を開くにはサインインしてください。',
  },
  ko: {
    phrase: 'Numinia를 어떻게 쓸지 정하세요.',
    forYou: '나를 위한 설정',
    yourAccount: '내 계정',
    sheet: { name: '내 프로필', line: '이름, 초상, 공개 항목. 그곳에서 수정합니다.' },
    look: { name: '화면', line: '낮 또는 밤.' },
    language: { name: '언어', line: 'Numinia를 읽는 언어.' },
    sessions: { name: '세션', line: '계정이 열려 있는 곳.' },
    data: { name: '내 데이터', line: '보관되는 정보와 가져가는 방법.' },
    erase: { name: '계정 삭제', line: '확인이 필요합니다.' },
    modeSystem: { name: '시스템에 맞춤', line: '자동으로 바뀝니다.' },
    modeDay: { name: '낮', line: '밝은 배경.' },
    modeNight: { name: '밤', line: '어두운 배경.' },
    choose: '선택',
    chosen: '선택됨',
    orbLabel: '설정 찾아보기',
    orbOpen: '이 설정 열기',
    doorTitle: '접속',
    doorPhrase: '‘설정’을 열려면 계정에 로그인하세요.',
  },
  'pt-br': {
    phrase: 'Decida como você usa a Numinia.',
    forYou: 'Para você',
    yourAccount: 'Sua conta',
    sheet: { name: 'Sua ficha', line: 'Nome, retrato e o que você mostra. Edita-se lá.' },
    look: { name: 'Aparência', line: 'Dia ou noite.' },
    language: { name: 'Idioma', line: 'Em que idioma você lê a Numinia.' },
    sessions: { name: 'Sessões', line: 'Onde sua conta está aberta.' },
    data: { name: 'Seus dados', line: 'O que se guarda de você e como levá-lo.' },
    erase: { name: 'Excluir a conta', line: 'Pede confirmação.' },
    modeSystem: { name: 'Como o seu sistema', line: 'Muda sozinho.' },
    modeDay: { name: 'Dia', line: 'Fundo claro.' },
    modeNight: { name: 'Noite', line: 'Fundo escuro.' },
    choose: 'Escolher',
    chosen: 'Escolhida',
    orbLabel: 'Descubra um ajuste',
    orbOpen: 'Abrir este ajuste',
    doorTitle: 'Acesso',
    doorPhrase: 'Entre na sua conta para abrir «Ajustes».',
  },
};
