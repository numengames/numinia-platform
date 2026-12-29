/** The version panel at the menu's foot, in the five languages. */
import type { SupportedLocale } from '@numinia/domain';

interface VersionPanelWords {
  readonly version: string;
  readonly versionHint: string;
  readonly code: string;
  readonly codeHint: string;
  readonly allChanges: string;
}

export const VERSION_PANEL_UI: Readonly<Record<SupportedLocale, VersionPanelWords>> = {
  es: {
    version: 'Versión',
    versionHint: 'La versión que estás usando ahora.',
    code: 'Código',
    codeHint: 'El punto exacto del repositorio del que sale tu versión.',
    allChanges: 'Ver todos los cambios',
  },
  en: {
    version: 'Version',
    versionHint: 'The version you are using now.',
    code: 'Code',
    codeHint: 'The exact point of the repository your version comes from.',
    allChanges: 'See all changes',
  },
  ja: {
    version: 'バージョン',
    versionHint: '現在お使いのバージョンです。',
    code: 'コード',
    codeHint: 'お使いのバージョンの元になるリポジトリ上の正確な地点です。',
    allChanges: 'すべての変更を見る',
  },
  ko: {
    version: '버전',
    versionHint: '지금 사용 중인 버전입니다.',
    code: '코드',
    codeHint: '사용 중인 버전이 만들어진 저장소의 정확한 지점입니다.',
    allChanges: '모든 변경 사항 보기',
  },
  'pt-br': {
    version: 'Versão',
    versionHint: 'A versão que você está usando agora.',
    code: 'Código',
    codeHint: 'O ponto exato do repositório de onde sai a sua versão.',
    allChanges: 'Ver todas as mudanças',
  },
};
