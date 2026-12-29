/**
 * «Copiar para IA» (IA-6): the button's words and the words of the text it
 * copies, in five locales. A community is «comunidad» and an encounter is
 * «encuentro» on screen; `{mcp}` and `{guide}` are filled by lib/copy-for-ai.ts.
 */

import type { SupportedLocale } from '@numinia/domain';
import type { CopyForAiWords } from '../lib/copy-for-ai';

export interface CopyForAiMessages {
  readonly label: string;
  readonly copied: string;
  readonly failed: string;
  readonly text: CopyForAiWords;
}

export const COPY_FOR_AI_UI: Readonly<Record<SupportedLocale, CopyForAiMessages>> = {
  en: {
    label: 'Copy for AI',
    copied: 'Copied for your AI',
    failed: 'Could not copy',
    text: {
      kinds: { world: 'World', encounter: 'Encounter', community: 'Community' },
      when: 'When',
      where: 'Where',
      link: 'Link',
      bring: 'Bring your own AI: connect it to the remote MCP server {mcp} (how to: {guide}).',
    },
  },
  es: {
    label: 'Copiar para IA',
    copied: 'Copiado para tu IA',
    failed: 'No se pudo copiar',
    text: {
      kinds: { world: 'Mundo', encounter: 'Encuentro', community: 'Comunidad' },
      when: 'Cuándo',
      where: 'Dónde',
      link: 'Enlace',
      bring: 'Trae tu propia IA: conéctala al servidor MCP remoto {mcp} (cómo: {guide}).',
    },
  },
  'pt-br': {
    label: 'Copiar para IA',
    copied: 'Copiado para a sua IA',
    failed: 'Não foi possível copiar',
    text: {
      kinds: { world: 'Mundo', encounter: 'Encontro', community: 'Comunidade' },
      when: 'Quando',
      where: 'Onde',
      link: 'Link',
      bring: 'Traga a sua própria IA: conecte-a ao servidor MCP remoto {mcp} (como: {guide}).',
    },
  },
  ja: {
    label: 'AI用にコピー',
    copied: 'AI用にコピーしました',
    failed: 'コピーできませんでした',
    text: {
      kinds: { world: 'ワールド', encounter: '集まり', community: 'コミュニティ' },
      when: '日時',
      where: '場所',
      link: 'リンク',
      bring:
        '自分のAIを連れてこられます。リモートMCPサーバー {mcp} に接続してください（手順: {guide}）。',
    },
  },
  ko: {
    label: 'AI용 복사',
    copied: 'AI용으로 복사했어요',
    failed: '복사하지 못했어요',
    text: {
      kinds: { world: '월드', encounter: '모임', community: '커뮤니티' },
      when: '언제',
      where: '어디서',
      link: '링크',
      bring: '나만의 AI를 데려오세요. 원격 MCP 서버 {mcp} 에 연결하면 됩니다 (방법: {guide}).',
    },
  },
};
