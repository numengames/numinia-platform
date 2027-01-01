/** The preview of downloading and updating (components/lap/admin/DownloadPreview.astro), in the five UI languages. */
import type { SupportedLocale } from '@numinia/domain';

export type PreviewSystem = 'linux' | 'windows';

export interface PreviewStep {
  /** Short name, on the step's button. */
  readonly label: string;
  readonly title: string;
  /** One text, or one per system when they differ. */
  readonly text: string | Readonly<Record<PreviewSystem, string>>;
}

export interface DownloadPreviewWords {
  readonly download: string;
  readonly status: string;
  readonly system: string;
  readonly flow: string;
  readonly install: string;
  readonly update: string;
  readonly previous: string;
  readonly next: string;
  /** The last step's button, the one after it, and what is said in between. */
  readonly finish: string;
  readonly again: string;
  readonly done: string;
  /** «{n}» and «{total}» are filled in by the component. */
  readonly position: string;
  readonly pack: string;
  readonly who: string;
  readonly data: string;
  readonly confirm: string;
  readonly systems: Readonly<
    Record<PreviewSystem, { readonly pack: string; readonly who: string }>
  >;
  readonly installSteps: readonly PreviewStep[];
  readonly updateSteps: readonly PreviewStep[];
}

export const DOWNLOAD_PREVIEW_UI: Readonly<Record<SupportedLocale, DownloadPreviewWords>> = {
  es: {
    download: 'Descargar Numinia',
    status: 'Vista previa · aún no disponible',
    system: 'Sistema',
    flow: 'Recorrido',
    install: 'Instalar',
    update: 'Actualizar',
    previous: 'Anterior',
    next: 'Siguiente',
    finish: 'Terminar simulación',
    again: 'Repetir simulación',
    done: 'Fin de la simulación: no se ha descargado, instalado ni reiniciado nada.',
    position: 'Paso {n} de {total}',
    pack: 'Paquete',
    who: 'Se instala',
    data: 'Tus datos',
    confirm: 'Simulación: acepto el reinicio al actualizar',
    systems: {
      linux: { pack: 'AppImage de 64 bits (x64)', who: 'Para tu usuario, sin root' },
      windows: { pack: 'Instalador .exe de 64 bits (x64)', who: 'Para tu usuario actual' },
    },
    installSteps: [
      {
        label: 'Descargar',
        title: 'Baja un solo archivo',
        text: {
          linux: 'El AppImage de Numinia para Linux.',
          windows: 'El instalador de Numinia para Windows.',
        },
      },
      {
        label: 'Instalar',
        title: 'Ábrelo con doble clic',
        text: {
          linux:
            'Si hace falta, permite ejecutarlo en sus propiedades. Después elige «Instalar y abrir».',
          windows: 'Sigue el asistente. Está en español.',
        },
      },
      {
        label: 'Abrir',
        title: 'Numinia en tu navegador',
        text: {
          linux: 'Para volver, búscala en el menú de aplicaciones.',
          windows: 'Para volver, usa el escritorio o el menú Inicio.',
        },
      },
    ],
    updateSteps: [
      {
        label: 'Revisar',
        title: 'Mira qué cambia',
        text: 'Lees las novedades antes de cambiar nada.',
      },
      {
        label: 'Copia',
        title: 'Primero, la copia',
        text: 'Se guardan tus datos y ajustes. Sin copia no hay actualización.',
      },
      {
        label: 'Confirmar',
        title: 'Tú decides cuándo',
        text: 'Numinia se detiene un momento y arranca con la versión nueva.',
      },
      {
        label: 'Datos',
        title: 'Tus datos se quedan',
        text: 'La actualización no los cambia. Si la versión nueva no arranca, vuelve la anterior.',
      },
    ],
  },
  en: {
    download: 'Download Numinia',
    status: 'Preview · not available yet',
    system: 'System',
    flow: 'Walkthrough',
    install: 'Install',
    update: 'Update',
    previous: 'Previous',
    next: 'Next',
    finish: 'Finish simulation',
    again: 'Run it again',
    done: 'Simulation over: nothing was downloaded, installed or restarted.',
    position: 'Step {n} of {total}',
    pack: 'Package',
    who: 'Installs',
    data: 'Your data',
    confirm: 'Simulation: I accept the restart when updating',
    systems: {
      linux: { pack: '64-bit (x64) AppImage', who: 'For your user, no root' },
      windows: { pack: '64-bit (x64) .exe installer', who: 'For the current user' },
    },
    installSteps: [
      {
        label: 'Download',
        title: 'Get a single file',
        text: {
          linux: 'The Numinia AppImage for Linux.',
          windows: 'The Numinia installer for Windows.',
        },
      },
      {
        label: 'Install',
        title: 'Double-click it',
        text: {
          linux:
            'If needed, allow it to run in its properties. Then choose “Instalar y abrir” (install and open).',
          windows: 'Follow the wizard. It is in Spanish.',
        },
      },
      {
        label: 'Open',
        title: 'Numinia in your browser',
        text: {
          linux: 'To come back, find it in the applications menu.',
          windows: 'To come back, use the desktop or the Start menu.',
        },
      },
    ],
    updateSteps: [
      {
        label: 'Review',
        title: 'See what changes',
        text: 'You read what is new before anything changes.',
      },
      {
        label: 'Backup',
        title: 'The copy comes first',
        text: 'Your data and settings are saved. No copy, no update.',
      },
      {
        label: 'Confirm',
        title: 'You choose when',
        text: 'Numinia stops for a moment and starts with the new version.',
      },
      {
        label: 'Data',
        title: 'Your data stays',
        text: 'The update does not change it. If the new version does not start, the previous one comes back.',
      },
    ],
  },
  ja: {
    download: 'Numiniaをダウンロード',
    status: 'プレビュー・まだ利用できません',
    system: 'システム',
    flow: '手順の案内',
    install: 'インストール',
    update: '更新',
    previous: '前へ',
    next: '次へ',
    finish: 'シミュレーションを終了',
    again: 'もう一度見る',
    done: 'シミュレーション終了：ダウンロード、インストール、再起動は行われていません。',
    position: 'ステップ {n}／{total}',
    pack: 'パッケージ',
    who: 'インストール先',
    data: 'データ',
    confirm: 'シミュレーション：更新時の再起動に同意する',
    systems: {
      linux: { pack: '64ビット（x64）AppImage', who: '自分のユーザーのみ（root不要）' },
      windows: { pack: '64ビット（x64）.exeインストーラー', who: '現在のユーザーのみ' },
    },
    installSteps: [
      {
        label: '入手',
        title: 'ファイルは一つだけ',
        text: {
          linux: 'Linux用のNuminia AppImageです。',
          windows: 'Windows用のNuminiaインストーラーです。',
        },
      },
      {
        label: '導入',
        title: 'ダブルクリックする',
        text: {
          linux:
            '必要ならプロパティで実行を許可し、「Instalar y abrir」（インストールして開く）を選びます。',
          windows: 'ウィザードに従います。表示はスペイン語です。',
        },
      },
      {
        label: '起動',
        title: 'ブラウザーでNuminiaを開く',
        text: {
          linux: '次回はアプリケーションメニューから開きます。',
          windows: '次回はデスクトップかスタートメニューから開きます。',
        },
      },
    ],
    updateSteps: [
      { label: '確認', title: '変更点を見る', text: '何かが変わる前に、新しい内容を読みます。' },
      {
        label: 'コピー',
        title: 'まずバックアップ',
        text: 'データと設定を保存します。コピーできなければ更新しません。',
      },
      {
        label: '同意',
        title: 'タイミングは自分で',
        text: 'Numiniaは一度停止し、新しいバージョンで起動します。',
      },
      {
        label: 'データ',
        title: 'データはそのまま',
        text: '更新でデータは変わりません。新しい版が起動しない場合は前の版に戻ります。',
      },
    ],
  },
  ko: {
    download: 'Numinia 다운로드',
    status: '미리보기 · 아직 사용할 수 없음',
    system: '시스템',
    flow: '과정 안내',
    install: '설치',
    update: '업데이트',
    previous: '이전',
    next: '다음',
    finish: '시뮬레이션 끝내기',
    again: '다시 보기',
    done: '시뮬레이션 종료: 다운로드, 설치, 재시작된 것은 없습니다.',
    position: '{total}단계 중 {n}단계',
    pack: '패키지',
    who: '설치 대상',
    data: '내 데이터',
    confirm: '시뮬레이션: 업데이트할 때의 재시작에 동의합니다',
    systems: {
      linux: { pack: '64비트(x64) AppImage', who: '내 사용자 계정, root 불필요' },
      windows: { pack: '64비트(x64) .exe 설치 프로그램', who: '현재 사용자 계정' },
    },
    installSteps: [
      {
        label: '받기',
        title: '파일 하나만 받기',
        text: {
          linux: 'Linux용 Numinia AppImage입니다.',
          windows: 'Windows용 Numinia 설치 프로그램입니다.',
        },
      },
      {
        label: '설치',
        title: '두 번 클릭해 열기',
        text: {
          linux:
            '필요하면 속성에서 실행을 허용한 뒤 «Instalar y abrir»(설치하고 열기)를 선택합니다.',
          windows: '설치 마법사를 따릅니다. 스페인어로 표시됩니다.',
        },
      },
      {
        label: '열기',
        title: '브라우저에서 Numinia 열기',
        text: {
          linux: '다음에는 애플리케이션 메뉴에서 엽니다.',
          windows: '다음에는 바탕 화면이나 시작 메뉴에서 엽니다.',
        },
      },
    ],
    updateSteps: [
      {
        label: '검토',
        title: '바뀌는 내용 보기',
        text: '무엇이든 바뀌기 전에 새 소식을 읽습니다.',
      },
      {
        label: '백업',
        title: '먼저 백업',
        text: '데이터와 설정을 저장합니다. 복사본이 없으면 업데이트하지 않습니다.',
      },
      {
        label: '확인',
        title: '시점은 내가 결정',
        text: 'Numinia가 잠시 멈춘 뒤 새 버전으로 시작합니다.',
      },
      {
        label: '데이터',
        title: '데이터는 그대로',
        text: '업데이트는 데이터를 바꾸지 않습니다. 새 버전이 시작되지 않으면 이전 버전으로 돌아갑니다.',
      },
    ],
  },
  'pt-br': {
    download: 'Baixar Numinia',
    status: 'Prévia · ainda não disponível',
    system: 'Sistema',
    flow: 'Passo a passo',
    install: 'Instalar',
    update: 'Atualizar',
    previous: 'Anterior',
    next: 'Próximo',
    finish: 'Encerrar simulação',
    again: 'Repetir simulação',
    done: 'Fim da simulação: nada foi baixado, instalado nem reiniciado.',
    position: 'Passo {n} de {total}',
    pack: 'Pacote',
    who: 'Instalação',
    data: 'Seus dados',
    confirm: 'Simulação: aceito a reinicialização ao atualizar',
    systems: {
      linux: { pack: 'AppImage de 64 bits (x64)', who: 'Para o seu usuário, sem root' },
      windows: { pack: 'Instalador .exe de 64 bits (x64)', who: 'Para o usuário atual' },
    },
    installSteps: [
      {
        label: 'Baixar',
        title: 'Um único arquivo',
        text: {
          linux: 'O AppImage do Numinia para Linux.',
          windows: 'O instalador do Numinia para Windows.',
        },
      },
      {
        label: 'Instalar',
        title: 'Abra com dois cliques',
        text: {
          linux:
            'Se preciso, permita a execução nas propriedades. Depois escolha “Instalar y abrir” (instalar e abrir).',
          windows: 'Siga o assistente. Ele está em espanhol.',
        },
      },
      {
        label: 'Abrir',
        title: 'Numinia no navegador',
        text: {
          linux: 'Para voltar, procure no menu de aplicativos.',
          windows: 'Para voltar, use a área de trabalho ou o menu Iniciar.',
        },
      },
    ],
    updateSteps: [
      {
        label: 'Revisar',
        title: 'Veja o que muda',
        text: 'Você lê as novidades antes de qualquer mudança.',
      },
      {
        label: 'Cópia',
        title: 'Primeiro, a cópia',
        text: 'Seus dados e ajustes são salvos. Sem cópia não há atualização.',
      },
      {
        label: 'Confirmar',
        title: 'Você decide quando',
        text: 'O Numinia para um instante e inicia com a versão nova.',
      },
      {
        label: 'Dados',
        title: 'Seus dados ficam',
        text: 'A atualização não os altera. Se a versão nova não iniciar, a anterior volta.',
      },
    ],
  },
};
