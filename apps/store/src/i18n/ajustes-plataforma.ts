/** The platform's own settings (components/lap/admin/AdminSettingsPage.astro), in the five UI languages. */
import type { SupportedLocale } from '@numinia/domain';

export interface PlatformSettingsWords {
  readonly phrase: string;
  readonly discover: string;
  readonly login: string;
  readonly on: string;
  readonly off: string;
  /** Where the setting cannot move: the open platform always asks to sign in. */
  readonly fixed: string;
  readonly onText: string;
  readonly offText: string;
  readonly change: string;
  readonly changeFailed: string;
  readonly failed: string;
  readonly refused: string;
  readonly goNow: string;
}

export const PLATFORM_SETTINGS_UI: Readonly<Record<SupportedLocale, PlatformSettingsWords>> = {
  es: {
    phrase: 'Lo que vale para toda la plataforma.',
    discover: 'Descubre',
    login: 'Entrar con cuenta',
    on: 'Encendida',
    off: 'Apagada',
    fixed: 'Fija',
    onText: 'Hay que entrar para operar.',
    offText: 'Quien la abre aquí ya es su dueño.',
    change: 'Cambiar',
    changeFailed: 'No se ha podido cambiar. Todo sigue como estaba.',
    failed: 'Ahora no se pueden leer los ajustes.',
    refused: 'Esta sala es solo para los Oráculos.',
    goNow: 'Volver a Ahora',
  },
  en: {
    phrase: 'What holds for the whole platform.',
    discover: 'Discover',
    login: 'Sign in with an account',
    on: 'On',
    off: 'Off',
    fixed: 'Fixed',
    onText: 'You have to sign in to operate.',
    offText: 'Whoever opens it here is already its owner.',
    change: 'Change',
    changeFailed: 'It could not be changed. Everything stays as it was.',
    failed: 'The settings cannot be read right now.',
    refused: 'This room is only for the Oracles.',
    goNow: 'Back to Now',
  },
  ja: {
    phrase: 'プラットフォーム全体に適用される設定です。',
    discover: '見つける',
    login: 'アカウントでログイン',
    on: 'オン',
    off: 'オフ',
    fixed: '固定',
    onText: '操作するにはログインが必要です。',
    offText: 'ここで開いた人は、すでに所有者です。',
    change: '変更',
    changeFailed: '変更できませんでした。設定は元のままです。',
    failed: '現在、設定を読み込めません。',
    refused: 'この部屋はオラクル専用です。',
    goNow: '「いま」に戻る',
  },
  ko: {
    phrase: '플랫폼 전체에 적용되는 설정입니다.',
    discover: '발견하기',
    login: '계정으로 로그인',
    on: '켜짐',
    off: '꺼짐',
    fixed: '고정',
    onText: '이용하려면 로그인해야 합니다.',
    offText: '여기에서 여는 사람은 이미 소유자입니다.',
    change: '변경',
    changeFailed: '변경하지 못했습니다. 설정은 그대로입니다.',
    failed: '지금은 설정을 읽을 수 없습니다.',
    refused: '이 방은 오라클 전용입니다.',
    goNow: '「지금」으로 돌아가기',
  },
  'pt-br': {
    phrase: 'O que vale para toda a plataforma.',
    discover: 'Descubra',
    login: 'Entrar com conta',
    on: 'Ligada',
    off: 'Desligada',
    fixed: 'Fixa',
    onText: 'É preciso entrar para operar.',
    offText: 'Quem a abre aqui já é seu dono.',
    change: 'Mudar',
    changeFailed: 'Não foi possível mudar. Tudo continua como estava.',
    failed: 'Agora não é possível ler os ajustes.',
    refused: 'Esta sala é só para os Oráculos.',
    goNow: 'Voltar a Agora',
  },
};
