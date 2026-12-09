import { describe, expect, it } from 'vitest';
import { formatLensPower } from './prescriptionEntry';

describe('lens power entry', () => {
  it.each([['1.', '+1.00'], ['1.5', '+1.50'], ['1.25', '+1.25'], ['.1', '+0.10'], ['.5', '+0.50'], ['.75', '+0.75'], ['-.75', '-0.75'], ['-1.5', '-1.50'], ['+0.50', '+0.50'], ['0', '+0.00']])('formats %s as %s after entry', (input, output) => {
    expect(formatLensPower(input)).toBe(output);
  });
  it.each(['', '-', '+', '.', '6/6', 'bad'])('preserves incomplete or non-power text %s', input => {
    expect(formatLensPower(input)).toBe(input);
  });
});
