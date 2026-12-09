import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import type { Customer } from '../types';
import { normalizePhone } from './phone';

const names = new Intl.DisplayNames(['en'], { type: 'region' });
export const phoneCountries = getCountries().map(country => ({ country, code: '+' + getCountryCallingCode(country), name: names.of(country) || country })).sort((a, b) => a.name.localeCompare(b.name));
export function canonicalPhone(value: string, countryCode?: string): string {
  const input = value.trim();
  if (!input) return '';
  // Preserve the seeded local placeholders and the existing India-only customer forms.
  if (!countryCode && /^\d{10}$/.test(normalizePhone(input))) return normalizePhone(input);
  if (!/^[+\d\s().-]+$/.test(input)) throw new Error('Enter a valid mobile number.');
  const combined = input.startsWith('+') ? input : `${countryCode || '+91'}${input.replace(/\D/g, '')}`;
  const parsed = parsePhoneNumberFromString(combined);
  if (!parsed?.isPossible()) throw new Error('Enter a valid mobile number for the selected country.');
  return parsed.number;
}
export function samePhone(a: Pick<Customer, 'phone' | 'countryCode'>, b: Pick<Customer, 'phone' | 'countryCode'>) {
  if (!a.phone.trim() || !b.phone.trim()) return false;
  const key = (c: typeof a) => c.phone.startsWith('+') ? c.phone.replace(/\D/g, '') : (c.countryCode || '+91').replace('+', '') + normalizePhone(c.phone).replace(/\D/g, '');
  return key(a) === key(b);
}
export function phoneParts(customer: Customer): { country: CountryCode; national: string } {
  const parsed = customer.phone.startsWith('+') ? parsePhoneNumberFromString(customer.phone) : undefined;
  const savedCountry = phoneCountries.some(c => c.country === customer.country) ? customer.country as CountryCode : 'IN';
  return { country: parsed?.country || savedCountry, national: parsed?.nationalNumber || normalizePhone(customer.phone) };
}
