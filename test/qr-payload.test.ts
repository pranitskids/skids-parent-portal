import { expect, it } from 'bun:test';
import { parseChildQrPayload } from '../src/workspaces/parent/qrPayload';

const student = '11111111-1111-4111-8111-111111111111';
const screening = '22222222-2222-4222-8222-222222222222';

it('parses AWS QR codes and /q URLs', () => {
  expect(parseChildQrPayload('ABCDEFGHIJKLMNOP')).toEqual({ kind: 'aws', code: 'ABCDEFGHIJKLMNOP' });
  expect(parseChildQrPayload('https://family.skids.clinic/q/ABCDEFGHIJKLMNOP')).toEqual({ kind: 'aws', code: 'ABCDEFGHIJKLMNOP' });
});

it('parses the exact legacy ops-screening URL', () => {
  expect(parseChildQrPayload(`${student}/${screening}`)).toEqual({ kind: 'legacy', legacyStudentId: student, legacyScreeningId: screening });
  expect(parseChildQrPayload(`https://parents.skids.clinic/ops-screening/${student}/${screening}`)).toEqual({ kind: 'legacy', legacyStudentId: student, legacyScreeningId: screening });
});

it('rejects partial, unrelated and ambiguous payloads', () => {
  expect(parseChildQrPayload(student)).toBeNull();
  expect(parseChildQrPayload(`https://example.com/ops-screening/${student}/${screening}`)).toBeNull();
  expect(parseChildQrPayload(`https://family.skids.clinic/ops-screening/${student}/${screening}`)).toBeNull();
  expect(parseChildQrPayload(`https://parents.skids.clinic/${student}/${screening}`)).toBeNull();
  expect(parseChildQrPayload(`https://parents.skids.clinic/ops-screening/${student}`)).toBeNull();
  expect(parseChildQrPayload('https://family.skids.clinic/q/not-a-code')).toBeNull();
});
