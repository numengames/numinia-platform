import type { SupportedLocale } from '@numinia/domain';

export interface DeviceWords {
  title: string;
  lifetime: string;
  current: string;
  started: string;
  expires: string;
  close: string;
  others: string;
  refresh: string;
  loading: string;
  unavailable: string;
  failed: string;
  changed: string;
  done: string;
}

export const DEVICE_UI: Record<SupportedLocale, DeviceWords> = {
  es: {
    title: 'Dispositivos con sesión abierta',
    lifetime:
      'Cada sesión dura hasta una hora desde la solicitud de firma. No se renueva automáticamente.',
    current: 'Este dispositivo',
    started: 'Solicitud de firma',
    expires: 'Caduca',
    close: 'Cerrar sesión',
    others: 'Cerrar las demás sesiones',
    refresh: 'Actualizar lista',
    loading: 'Consultando sesiones…',
    unavailable: 'No se han podido consultar las sesiones. Actualiza la lista.',
    failed: 'No se ha podido confirmar el cierre. Actualiza la lista antes de volver a intentarlo.',
    changed:
      'La sesión ha cambiado. No se confirmó el cierre. Revisa tu cuenta antes de continuar.',
    done: 'Cierre de sesión confirmado.',
  },
  en: {
    title: 'Signed-in devices',
    lifetime:
      'Sessions last up to one hour from the signature request and do not renew automatically.',
    current: 'This device',
    started: 'Signature requested',
    expires: 'Expires',
    close: 'Sign out',
    others: 'Sign out of all other sessions',
    refresh: 'Refresh list',
    loading: 'Checking sessions…',
    unavailable: 'Could not load sessions. Refresh the list.',
    failed: 'Could not confirm sign-out. Refresh the list before trying again.',
    changed:
      'Your session changed. Sign-out was not confirmed. Check your account before continuing.',
    done: 'Sign-out confirmed.',
  },
  'pt-br': {
    title: 'Dispositivos conectados',
    lifetime:
      'Cada sessão dura até uma hora a partir da solicitação de assinatura e não se renova automaticamente.',
    current: 'Este dispositivo',
    started: 'Solicitação de assinatura',
    expires: 'Expira',
    close: 'Encerrar sessão',
    others: 'Encerrar as outras sessões',
    refresh: 'Atualizar lista',
    loading: 'Consultando sessões…',
    unavailable: 'Não foi possível consultar as sessões. Atualize a lista.',
    failed:
      'Não foi possível confirmar o encerramento. Atualize a lista antes de tentar novamente.',
    changed:
      'A sessão mudou. O encerramento não foi confirmado. Confira sua conta antes de continuar.',
    done: 'Encerramento confirmado.',
  },
  ja: {
    title: 'ログイン中の端末',
    lifetime: 'セッションは署名がリクエストされた時点から最長1時間有効です。自動延長はありません。',
    current: 'この端末',
    started: '署名のリクエスト',
    expires: '有効期限',
    close: 'ログアウト',
    others: '他のすべてのセッションを終了',
    refresh: '一覧を更新',
    loading: 'セッションを確認中…',
    unavailable: 'セッションを取得できませんでした。一覧を更新してください。',
    failed: 'ログアウトを確認できませんでした。一覧を更新してからもう一度お試しください。',
    changed:
      'セッションが変わりました。ログアウトを確認できませんでした。続ける前にアカウントを確認してください。',
    done: 'ログアウトを確認しました。',
  },
  ko: {
    title: '로그인한 기기',
    lifetime: '세션은 서명 요청 시점부터 최대 1시간 동안 유지되며 자동으로 연장되지 않습니다.',
    current: '현재 기기',
    started: '서명 요청',
    expires: '만료',
    close: '로그아웃',
    others: '다른 모든 세션 종료',
    refresh: '목록 새로고침',
    loading: '세션 확인 중…',
    unavailable: '세션을 불러올 수 없습니다. 목록을 새로고침하세요.',
    failed: '로그아웃을 확인할 수 없습니다. 목록을 새로고침한 후 다시 시도하세요.',
    changed:
      '세션이 변경되었습니다. 로그아웃을 확인할 수 없습니다. 계속하기 전에 계정을 확인하세요.',
    done: '로그아웃이 확인되었습니다.',
  },
};
