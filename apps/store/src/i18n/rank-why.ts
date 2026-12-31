/**
 * Why a rank cannot be given, on the screens that offer ranks. Keyed by the reason judgeGrant
 * (lib/census-rules.ts) answers.
 */
import type { SupportedLocale } from '@numinia/domain';

const ORDER: readonly SupportedLocale[] = ['es', 'en', 'ja', 'ko', 'pt-br'];

const WHY: Readonly<Record<string, readonly string[]>> = {
  'An owner is never changed from the census': [
    'El rango de un propietario no se cambia desde aquí.',
    'An owner’s rank is not changed from here.',
    '所有者のランクはここでは変更できません。',
    '소유자의 등급은 여기에서 바꿀 수 없습니다.',
    'O nível de um proprietário não se muda aqui.',
  ],
  'Nobody changes their own rank': [
    'Nadie cambia su propio rango.',
    'Nobody changes their own rank.',
    '自分のランクは変更できません。',
    '자신의 등급은 바꿀 수 없습니다.',
    'Ninguém muda o próprio nível.',
  ],
  'Only an owner appoints or removes an Oracle': [
    'Solo un propietario nombra o retira a un Oráculo.',
    'Only an owner appoints or removes an Oracle.',
    'オラクルの任命と解任は所有者だけができます。',
    '오라클은 소유자만 임명하거나 해임할 수 있습니다.',
    'Só um proprietário nomeia ou retira um Oráculo.',
  ],
  'Nobody acts upward': [
    'Su rango es igual o superior al tuyo.',
    'Their rank is equal to or above yours.',
    '相手のランクはあなたと同じか上です。',
    '상대의 등급이 나와 같거나 높습니다.',
    'O nível desta pessoa é igual ou superior ao seu.',
  ],
  'Promoting an Archon takes an Oracle': [
    'Solo un Oráculo nombra Arcontes.',
    'Only an Oracle appoints Archons.',
    'アルコンを任命できるのはオラクルだけです。',
    '아르콘은 오라클만 임명할 수 있습니다.',
    'Só um Oráculo nomeia Arcontes.',
  ],
};

/** The reason in words; undefined when there is none. */
export const rankWhy = (reason: string | undefined, locale: SupportedLocale): string | undefined =>
  reason === undefined ? undefined : WHY[reason]?.[ORDER.indexOf(locale)];
