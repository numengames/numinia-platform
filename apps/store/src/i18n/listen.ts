/** Words of the audio-file button and of the bar it opens. */
import type { SupportedLocale } from '@numinia/domain';
import type { ListenStrings } from '../lib/listen';

export interface FileListenStrings extends ListenStrings {
  /** The button's words. */
  readonly hear: string;
  readonly hearPause: string;
}

export const FILE_LISTEN: Readonly<Record<SupportedLocale, FileListenStrings>> = {
  es: {
    hear: 'Oír',
    hearPause: 'Pausar',
    player: 'Barra de escuchar',
    position: 'Posición',
    positionText: '{at} de {total}',
    play: 'Escuchar',
    pause: 'Pausar',
    stop: 'Cerrar',
    rateAria: 'Velocidad: {rate}x. Pulsa para cambiar',
  },
  en: {
    hear: 'Play',
    hearPause: 'Pause',
    player: 'Listening bar',
    position: 'Position',
    positionText: '{at} of {total}',
    play: 'Listen',
    pause: 'Pause',
    stop: 'Close',
    rateAria: 'Playback rate: {rate}x. Press to change',
  },
  'pt-br': {
    hear: 'Ouvir',
    hearPause: 'Pausar',
    player: 'Barra de áudio',
    position: 'Posição',
    positionText: '{at} de {total}',
    play: 'Ouvir',
    pause: 'Pausar',
    stop: 'Fechar',
    rateAria: 'Velocidade: {rate}x. Pressione para mudar',
  },
  ja: {
    hear: '聴く',
    hearPause: '一時停止',
    player: '再生バー',
    position: '再生位置',
    positionText: '{total} 中 {at}',
    play: '再生',
    pause: '一時停止',
    stop: '閉じる',
    rateAria: '速度：{rate}倍。押して変更',
  },
  ko: {
    hear: '듣기',
    hearPause: '일시정지',
    player: '재생 바',
    position: '재생 위치',
    positionText: '{total} 중 {at}',
    play: '재생',
    pause: '일시정지',
    stop: '닫기',
    rateAria: '속도: {rate}배. 눌러서 변경',
  },
};
