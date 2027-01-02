/** Words of the «Test» room's list of QA world adventures. */
import type { SupportedLocale } from '@numinia/domain';

interface LabAdventuresWords {
  readonly title: string;
  readonly enter: string;
  readonly how: string;
  readonly steps: string;
  readonly none: string;
  readonly stopped: string;
  readonly unavailable: string;
}

export const LAB_ADVENTURES_UI: Record<SupportedLocale, LabAdventuresWords> = {
  es: {
    title: 'Aventuras del mundo de QA',
    enter: 'Entrar al mundo de QA',
    how: 'Dentro, abre «Aventuras» en el libro y elige una de esta lista.',
    steps: 'Pasos',
    none: 'El mundo de QA no tiene aventuras preparadas.',
    stopped: 'El mundo de QA está parado. Arráncalo desde el taller y recarga esta página.',
    unavailable: 'No se puede leer la lista de aventuras del mundo de QA.',
  },
  en: {
    title: 'QA world adventures',
    enter: 'Enter the QA world',
    how: 'Inside, open “Adventures” in the book and pick one from this list.',
    steps: 'Steps',
    none: 'The QA world has no prepared adventures.',
    stopped: 'The QA world is stopped. Start it from the workshop and reload this page.',
    unavailable: 'The list of QA world adventures cannot be read.',
  },
  'pt-br': {
    title: 'Aventuras do mundo de QA',
    enter: 'Entrar no mundo de QA',
    how: 'Lá dentro, abra «Aventuras» no livro e escolha uma desta lista.',
    steps: 'Passos',
    none: 'O mundo de QA não tem aventuras preparadas.',
    stopped: 'O mundo de QA está parado. Inicie-o pela oficina e recarregue esta página.',
    unavailable: 'Não é possível ler a lista de aventuras do mundo de QA.',
  },
  ja: {
    title: 'QAワールドのアドベンチャー',
    enter: 'QAワールドに入る',
    how: '中に入ったら本の「アドベンチャー」を開き、この一覧から選んでください。',
    steps: 'ステップ',
    none: 'QAワールドに用意されたアドベンチャーはありません。',
    stopped:
      'QAワールドは停止しています。ワークショップから起動して、このページを再読み込みしてください。',
    unavailable: 'QAワールドのアドベンチャー一覧を読み込めません。',
  },
  ko: {
    title: 'QA 월드의 모험',
    enter: 'QA 월드 입장',
    how: '들어가서 책의 «모험»을 열고 이 목록에서 하나를 고르세요.',
    steps: '단계',
    none: 'QA 월드에 준비된 모험이 없습니다.',
    stopped: 'QA 월드가 멈춰 있습니다. 작업장에서 시작한 뒤 이 페이지를 새로고침하세요.',
    unavailable: 'QA 월드의 모험 목록을 읽을 수 없습니다.',
  },
};
