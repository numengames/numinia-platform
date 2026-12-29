import { describe, expect, it } from 'vitest';
import { WORLD_PROFILE_UI } from '../../i18n/world-profile';
import { aiStatus, entersStatus, functionsStatus, profileStatus } from '../world-gestion';

const es = WORLD_PROFILE_UI.es.gestion.status;
const en = WORLD_PROFILE_UI.en.gestion.status;
const loading = { at: 'loading' } as const;
const failed = { at: 'failed' } as const;
const ready = <T>(value: T) => ({ at: 'ready', value }) as const;

describe('the management index’s lines', () => {
  it('says «reading» before a section has answered and «unavailable» when it cannot', () => {
    expect(entersStatus(loading, es)).toBe('Leyendo…');
    expect(aiStatus(loading, es)).toBe('Leyendo…');
    expect(functionsStatus(loading, en)).toBe('Reading…');
    expect(entersStatus(failed, es)).toBe('No disponible');
    expect(aiStatus(failed, en)).toBe('Unavailable');
    expect(functionsStatus(failed, es)).toBe('No disponible');
  });

  it('counts the roles and the people who enter', () => {
    expect(entersStatus(ready({ everyone: false, roles: 2, people: 3 }), es)).toBe(
      '2 roles · 3 personas',
    );
    expect(entersStatus(ready({ everyone: false, roles: 1, people: 1 }), es)).toBe(
      '1 rol · 1 persona',
    );
    expect(entersStatus(ready({ everyone: false, roles: 1, people: 2 }), en)).toBe(
      '1 role · 2 people',
    );
  });

  it('says «owners only» when no role but the owners enter, and «anyone» when the base role lets all in', () => {
    expect(entersStatus(ready({ everyone: false, roles: 0, people: 2 }), es)).toBe(
      'Solo titulares · 2 personas',
    );
    expect(entersStatus(ready({ everyone: true, roles: 0, people: 9 }), es)).toBe(
      'Cualquier persona',
    );
  });

  it('counts the AIs', () => {
    expect(aiStatus(ready(0), es)).toBe('Ninguna todavía');
    expect(aiStatus(ready(1), es)).toBe('1 IA');
    expect(aiStatus(ready(3), es)).toBe('3 IAs');
  });

  it('counts the functions that are on', () => {
    expect(functionsStatus(ready({ on: 2, total: 3 }), es)).toBe('2 de 3 encendidas');
    expect(functionsStatus(ready({ on: 0, total: 3 }), en)).toBe('0 of 3 on');
  });

  it('says whether the profile can be published, or how much it lacks', () => {
    expect(profileStatus(0, es)).toBe('Lista para publicar');
    expect(profileStatus(1, es)).toBe('Falta 1 dato');
    expect(profileStatus(3, es)).toBe('Faltan 3 datos');
  });

  it('has the same lines in every locale', () => {
    for (const words of Object.values(WORLD_PROFILE_UI)) {
      expect(Object.keys(words.gestion.status).sort()).toEqual(Object.keys(es).sort());
      expect(Object.keys(words.gestion.sections)).toEqual(['enters', 'ai', 'functions', 'profile']);
    }
  });
});
