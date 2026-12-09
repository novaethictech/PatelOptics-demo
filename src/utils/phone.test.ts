import { describe, expect, it } from 'vitest';
import { normalizePhone } from './phone';
describe('Indian contact normalization', () => {
  it.each(['9876543210', '98765 43210', '+91 98765-43210', '+91 (98765) 43210', '0091 9876543210'])('normalizes %s', input => expect(normalizePhone(input)).toBe('9876543210'));
  it.each(['+1 9876543210', '919876543210', '987654321011', '98abc543210'])('does not silently convert invalid or foreign input %s', input => expect(normalizePhone(input)).not.toMatch(/^\d{10}$/));
});
