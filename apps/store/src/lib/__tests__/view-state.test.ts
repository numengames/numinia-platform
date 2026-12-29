import { describe, expect, it } from 'vitest';
import { monthFromSearch, viewFromSearch, withChoice } from '../view-state';

const offered = ['grid', 'list', 'month'];
const built = ['2026-11', '2026-12', '2027-01'];

describe('viewFromSearch', () => {
  it('reads the views the page offers', () => {
    expect(viewFromSearch('?vista=mes', offered)).toBe('month');
    expect(viewFromSearch('?vista=lista', offered)).toBe('list');
  });
  it('ignores a first visit, a stranger and a view this page lacks', () => {
    expect(viewFromSearch('', offered)).toBeUndefined();
    expect(viewFromSearch('?vista=xyz', offered)).toBeUndefined();
    expect(viewFromSearch('?vista=__proto__', offered)).toBeUndefined();
    expect(viewFromSearch('?vista=mes', ['grid', 'list'])).toBeUndefined();
  });
});

describe('monthFromSearch', () => {
  it('reads a built month and ignores the rest', () => {
    expect(monthFromSearch('?mes=2027-01', built)).toBe('2027-01');
    expect(monthFromSearch('?mes=2030-01', built)).toBeUndefined();
    expect(monthFromSearch('?mes=nope', built)).toBeUndefined();
    expect(monthFromSearch('', built)).toBeUndefined();
  });
});

describe('withChoice', () => {
  it('writes the view and the month, keeping other parameters', () => {
    expect(withChoice('?q=a', { view: 'month' }, '2026-12')).toBe('?q=a&vista=mes');
    expect(withChoice('?vista=mes', { month: '2027-01' }, '2026-12')).toBe(
      '?vista=mes&mes=2027-01',
    );
    expect(withChoice('', { view: 'list' }, '2026-12')).toBe('?vista=lista');
  });
  it('leaves no trace for the grid and for today', () => {
    expect(withChoice('?vista=mes&mes=2027-01', { view: 'grid' }, '2026-12')).toBe('?mes=2027-01');
    expect(withChoice('?mes=2027-01', { month: '2026-12' }, '2026-12')).toBe('');
    expect(withChoice('?mes=2027-01', { month: undefined }, '2026-12')).toBe('');
    expect(withChoice('?vista=x', { view: undefined }, '2026-12')).toBe('');
  });
  it('leaves the other choice alone', () => {
    expect(withChoice('?vista=mes&mes=2027-01', {}, '2026-12')).toBe('?vista=mes&mes=2027-01');
  });
});
