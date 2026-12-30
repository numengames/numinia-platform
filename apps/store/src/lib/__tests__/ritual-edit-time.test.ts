import { describe, expect, it } from 'vitest';
import { editTime, storedTime } from '../ritual-edit-time';

describe('local encounter editor', () => {
  it('keeps calendar dates as dates and rejects non-existent input', () => {
    expect(editTime('2031-02-01')).toBe('2031-02-01');
    expect(storedTime('2031-02-02', '2031-02-01')).toBe('2031-02-02');
    expect(storedTime('', '2031-02-01')).toBeNull();
    expect(storedTime('2031-02-30', '2031-02-01')).toBeNull();
    expect(storedTime('2031-02-30T12:00', '2031-02-01T10:00:00.000Z')).toBeNull();
    expect(storedTime('invalid', '2031-02-01T10:00:00.000Z')).toBeNull();
  });

  it('uses the device clock, preserving a repeated hour and sub-minute precision when unchanged', () => {
    for (const iso of [
      '2031-02-01T00:30:00.000Z',
      '2031-02-01T00:30:59.125Z',
      '2031-02-01T00:30:59.000Z',
      '2031-02-01T00:30:00.100Z',
      '2031-10-26T01:30:00.000Z',
    ]) {
      const field = editTime(iso);
      expect(storedTime(field, iso)).toBe(iso);
    }
    const local = '2031-02-01T19:45';
    const utc = new Date(local).toISOString();
    expect(editTime(utc)).toBe(local);
    expect(storedTime(local, '2031-01-01T00:00:00.000Z')).toBe(utc);
  });
});
