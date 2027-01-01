/** The preview of downloading and updating (components/lap/admin/DownloadPreview.astro), in the five UI languages. */
import type { SupportedLocale } from '@numinia/domain';

export interface PreviewStep {
  readonly title: string;
  readonly text: string;
  /** The label of the step's control, which is drawn disabled. */
  readonly control: string;
}

export interface DownloadPreviewWords {
  readonly download: string;
  readonly status: string;
  readonly notice: string;
  readonly systems: string;
  readonly notAvailable: string;
  readonly downloadFor: string;
  readonly needs: string;
  readonly first: string;
  readonly update: string;
  readonly firstSteps: readonly PreviewStep[];
  readonly updateSteps: readonly PreviewStep[];
}

export const DOWNLOAD_PREVIEW_UI: Readonly<Record<SupportedLocale, DownloadPreviewWords>> = {
  es: {
    download: 'Descargar Numinia',
    status: 'Vista previa · aún no disponible',
    notice:
      'Así será descargar, instalar y actualizar Numinia. Todavía no se puede descargar, instalar ni actualizar nada desde aquí.',
    systems: 'Elige tu sistema',
    notAvailable: 'Aún no disponible',
    downloadFor: 'Descargar para',
    needs: '64 bits (x64)',
    first: 'Primera instalación',
    update: 'Actualización',
    firstSteps: [
      {
        title: 'Descargar',
        text: 'Elegirás el paquete de tu sistema, Linux o Windows.',
        control: 'Descargar',
      },
      {
        title: 'Instalar',
        text: 'Abrirás el instalador y seguirás sus indicaciones.',
        control: 'Instalar',
      },
      {
        title: 'Abrir Numinia',
        text: 'Al terminar, abrirás Numinia y completarás la configuración inicial.',
        control: 'Abrir',
      },
    ],
    updateSteps: [
      {
        title: 'Aviso',
        text: 'Cuando exista una versión nueva, se avisará aquí.',
        control: 'Ver aviso',
      },
      {
        title: 'Revisar',
        text: 'Antes de cambiar nada, podrás leer qué trae la versión nueva.',
        control: 'Revisar cambios',
      },
      {
        title: 'Copia de seguridad',
        text: 'Se hará una copia antes de actualizar.',
        control: 'Crear copia',
      },
      {
        title: 'Confirmar el reinicio',
        text: 'Numinia solo se reiniciará cuando lo confirmes.',
        control: 'Reiniciar y actualizar',
      },
      {
        title: 'Conservar tus datos',
        text: 'Al volver, tus datos seguirán donde estaban.',
        control: 'Comprobar datos',
      },
    ],
  },
  en: {
    download: 'Download Numinia',
    status: 'Preview · not available yet',
    notice:
      'This is how downloading, installing and updating Numinia will work. Nothing can be downloaded, installed or updated from here yet.',
    systems: 'Choose your system',
    notAvailable: 'Not available yet',
    downloadFor: 'Download for',
    needs: '64-bit (x64)',
    first: 'First installation',
    update: 'Update',
    firstSteps: [
      {
        title: 'Download',
        text: 'You will pick the package for your system, Linux or Windows.',
        control: 'Download',
      },
      {
        title: 'Install',
        text: 'You will open the installer and follow its instructions.',
        control: 'Install',
      },
      {
        title: 'Open Numinia',
        text: 'When it finishes, you will open Numinia and complete the first setup.',
        control: 'Open',
      },
    ],
    updateSteps: [
      {
        title: 'Notice',
        text: 'When a new version exists, you will be told here.',
        control: 'View notice',
      },
      {
        title: 'Review',
        text: 'Before anything changes, you will be able to read what the new version brings.',
        control: 'Review changes',
      },
      { title: 'Backup', text: 'A copy will be made before updating.', control: 'Make a copy' },
      {
        title: 'Confirm the restart',
        text: 'Numinia will restart only when you confirm it.',
        control: 'Restart and update',
      },
      {
        title: 'Keep your data',
        text: 'When it comes back, your data will be where it was.',
        control: 'Check data',
      },
    ],
  },
  ja: {
    download: 'Numiniaをダウンロード',
    status: 'プレビュー・まだ利用できません',
    notice:
      'Numiniaのダウンロード、インストール、更新は今後このように行います。現在、ここからは何もダウンロード、インストール、更新できません。',
    systems: 'システムを選ぶ',
    notAvailable: 'まだ利用できません',
    downloadFor: 'ダウンロード：',
    needs: '64ビット（x64）',
    first: '初めてのインストール',
    update: '更新',
    firstSteps: [
      {
        title: 'ダウンロード',
        text: 'お使いのシステム（LinuxまたはWindows）用のパッケージを選びます。',
        control: 'ダウンロード',
      },
      {
        title: 'インストール',
        text: 'インストーラーを開き、指示に従います。',
        control: 'インストール',
      },
      {
        title: 'Numiniaを開く',
        text: '完了したらNuminiaを開き、初期設定を行います。',
        control: '開く',
      },
    ],
    updateSteps: [
      {
        title: 'お知らせ',
        text: '新しいバージョンが出たら、ここでお知らせします。',
        control: 'お知らせを見る',
      },
      {
        title: '内容の確認',
        text: '何かが変わる前に、新しいバージョンの内容を読めます。',
        control: '変更点を確認',
      },
      { title: 'バックアップ', text: '更新の前にコピーを作成します。', control: 'コピーを作成' },
      {
        title: '再起動の確認',
        text: '確認するまで、Numiniaは再起動しません。',
        control: '再起動して更新',
      },
      {
        title: 'データの保持',
        text: '再起動後も、データはそのまま残ります。',
        control: 'データを確認',
      },
    ],
  },
  ko: {
    download: 'Numinia 다운로드',
    status: '미리보기 · 아직 사용할 수 없음',
    notice:
      '앞으로 Numinia를 다운로드하고 설치하고 업데이트하는 과정입니다. 아직 여기에서는 아무것도 다운로드, 설치, 업데이트할 수 없습니다.',
    systems: '시스템 선택',
    notAvailable: '아직 사용할 수 없음',
    downloadFor: '다운로드:',
    needs: '64비트(x64)',
    first: '처음 설치',
    update: '업데이트',
    firstSteps: [
      {
        title: '다운로드',
        text: '내 시스템(Linux 또는 Windows)에 맞는 패키지를 선택합니다.',
        control: '다운로드',
      },
      { title: '설치', text: '설치 프로그램을 열고 안내를 따릅니다.', control: '설치' },
      {
        title: 'Numinia 열기',
        text: '완료되면 Numinia를 열고 초기 설정을 마칩니다.',
        control: '열기',
      },
    ],
    updateSteps: [
      { title: '알림', text: '새 버전이 나오면 여기에서 알려 드립니다.', control: '알림 보기' },
      {
        title: '검토',
        text: '변경하기 전에 새 버전의 내용을 읽을 수 있습니다.',
        control: '변경 사항 검토',
      },
      { title: '백업', text: '업데이트하기 전에 복사본을 만듭니다.', control: '복사본 만들기' },
      {
        title: '다시 시작 확인',
        text: '확인해야만 Numinia가 다시 시작됩니다.',
        control: '다시 시작하고 업데이트',
      },
      {
        title: '데이터 유지',
        text: '다시 시작한 뒤에도 데이터는 그대로 남습니다.',
        control: '데이터 확인',
      },
    ],
  },
  'pt-br': {
    download: 'Baixar Numinia',
    status: 'Prévia · ainda não disponível',
    notice:
      'É assim que será baixar, instalar e atualizar o Numinia. Ainda não é possível baixar, instalar nem atualizar nada por aqui.',
    systems: 'Escolha seu sistema',
    notAvailable: 'Ainda não disponível',
    downloadFor: 'Baixar para',
    needs: '64 bits (x64)',
    first: 'Primeira instalação',
    update: 'Atualização',
    firstSteps: [
      {
        title: 'Baixar',
        text: 'Você vai escolher o pacote do seu sistema, Linux ou Windows.',
        control: 'Baixar',
      },
      {
        title: 'Instalar',
        text: 'Você vai abrir o instalador e seguir as instruções.',
        control: 'Instalar',
      },
      {
        title: 'Abrir o Numinia',
        text: 'Ao terminar, você vai abrir o Numinia e concluir a configuração inicial.',
        control: 'Abrir',
      },
    ],
    updateSteps: [
      {
        title: 'Aviso',
        text: 'Quando houver uma versão nova, o aviso aparecerá aqui.',
        control: 'Ver aviso',
      },
      {
        title: 'Revisar',
        text: 'Antes de qualquer mudança, você poderá ler o que a versão nova traz.',
        control: 'Revisar mudanças',
      },
      {
        title: 'Cópia de segurança',
        text: 'Uma cópia será feita antes de atualizar.',
        control: 'Criar cópia',
      },
      {
        title: 'Confirmar o reinício',
        text: 'O Numinia só reiniciará quando você confirmar.',
        control: 'Reiniciar e atualizar',
      },
      {
        title: 'Conservar seus dados',
        text: 'Ao voltar, seus dados estarão onde estavam.',
        control: 'Verificar dados',
      },
    ],
  },
};
