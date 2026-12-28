import { describe, expect, it } from 'vitest';
import { COMMUNITY_FORMS, DEFAULT_FORM, FORM_ICON, kindOfForm, readForm } from '../community-form';

describe('readForm', () => {
  it('reads each of the five forms and nothing else', () => {
    expect(COMMUNITY_FORMS).toHaveLength(5);
    for (const form of COMMUNITY_FORMS) expect(readForm(form)).toBe(form);
    expect(readForm('club')).toBeNull();
    expect(readForm(3)).toBeNull();
    expect(readForm(undefined)).toBeNull();
  });
});

describe('kindOfForm', () => {
  it('writes each form as a kind in Spanish and English', () => {
    expect(kindOfForm('home')).toEqual({ es: 'Hogar', en: 'Home' });
    expect(kindOfForm(DEFAULT_FORM)).toEqual({ es: 'Grupo', en: 'Group' });
    for (const form of COMMUNITY_FORMS) expect(FORM_ICON[form]).not.toBe('');
  });
});
