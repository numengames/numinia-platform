import { describe, expect, it } from 'vitest';
import { initialsOf, orgFromSearch } from '../org-param';

describe('org-param', () => {
  it('reads a well-formed org id and rejects anything else', () => {
    expect(orgFromSearch('?org=acc_t_1')).toBe('acc_t_1');
    expect(orgFromSearch('')).toBeNull();
    expect(orgFromSearch('?org=a b')).toBeNull();
    expect(orgFromSearch(`?org=${'a'.repeat(65)}`)).toBeNull();
  });

  it('builds initials from two words or from one', () => {
    expect(initialsOf('Numen Games Studio')).toBe('NG');
    expect(initialsOf('  numen  ')).toBe('NU');
    expect(initialsOf('x')).toBe('X');
    expect(initialsOf('')).toBe('');
  });
});
