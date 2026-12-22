import { expect, it } from 'bun:test';
import { whatsappLink } from '../src/auth/QrSignInScreen';

it('QR WhatsApp button: wa.me with "LEAP <code>", only for a valid Indian business number', () => {
  expect(whatsappLink('+91 90000 00000', 'ABCDEFGHIJKLMNOP')).toBe('https://wa.me/919000000000?text=LEAP%20ABCDEFGHIJKLMNOP');
  expect(whatsappLink(undefined, 'ABCDEFGHIJKLMNOP')).toBeNull();
  expect(whatsappLink('12345', 'ABCDEFGHIJKLMNOP')).toBeNull();
});
