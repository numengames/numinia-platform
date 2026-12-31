import type { SupportedLocale } from '@numinia/domain';
import './list-load.css';

const messages = {
  es: [
    'Cancelar',
    'Reintentar',
    'Carga cancelada.',
    'No se pudo cargar la lista. Comprueba la conexión.',
    'La consulta tardó demasiado.',
    'Demasiadas consultas. Espera un momento.',
    'Ya puedes volver a intentarlo.',
  ],
  en: [
    'Cancel',
    'Retry',
    'Loading cancelled.',
    'Could not load the list. Check your connection.',
    'The request timed out.',
    'Too many requests. Please wait.',
    'You can try again now.',
  ],
  'pt-br': [
    'Cancelar',
    'Tentar novamente',
    'Carregamento cancelado.',
    'Não foi possível carregar a lista. Verifique a conexão.',
    'A consulta demorou demais.',
    'Muitas consultas. Aguarde um momento.',
    'Já pode tentar novamente.',
  ],
  ja: [
    'キャンセル',
    '再試行',
    '読み込みをキャンセルしました。',
    '一覧を読み込めません。接続を確認してください。',
    '時間切れです。',
    'リクエストが多すぎます。しばらくお待ちください。',
    '再試行できます。',
  ],
  ko: [
    '취소',
    '다시 시도',
    '불러오기를 취소했습니다.',
    '목록을 불러올 수 없습니다. 연결을 확인하세요.',
    '요청 시간이 초과되었습니다.',
    '요청이 너무 많습니다. 잠시 기다리세요.',
    '이제 다시 시도할 수 있습니다.',
  ],
} as const;

/** Static markup shared by Astro and islands. bindListLoad owns the status and the same button throughout. */
export function ListLoad({
  locale,
  loading,
  metric,
  focus,
  rows = false,
  inline = false,
  unbound,
}: {
  locale: SupportedLocale;
  loading: string;
  metric: string;
  focus: string;
  rows?: boolean;
  inline?: boolean;
  unbound?: string;
}) {
  const [cancel, retry, cancelled, failed, timeout, limited, available] = messages[locale];
  return (
    <div
      data-list-load="loading"
      data-focus={focus}
      data-metric-prefix={metric}
      data-loading={loading}
      data-cancel={cancel}
      data-retry={retry}
      data-cancelled={cancelled}
      data-failed={failed}
      data-timeout={timeout}
      data-limited={limited}
      data-available={available}
      data-unbound={unbound}
      data-inline={inline || undefined}
      data-rows={rows || undefined}
    >
      <div data-reserve aria-busy="true">
        <div aria-hidden="true">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <span data-slot key={i} />
          ))}
        </div>
      </div>
      <div className="list-load-actions">
        <span role="status" aria-atomic="true">
          {loading}
        </span>
        <button
          type="button"
          className="btn btn-fantasma"
          data-metric={`${metric}-cancel`}
          disabled
        >
          {cancel}
        </button>
      </div>
    </div>
  );
}
