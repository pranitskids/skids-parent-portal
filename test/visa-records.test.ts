import { describe, expect, it } from 'bun:test';
import type { GoldVisaStatusResponse, ParentChildSummary } from '../src/api/types';
import { activeVisaRecords, toBundle } from '../src/workspaces/parent/report/fromPlatform';

const future = '2099-01-01T00:00:00.000Z';
const past = '2000-01-01T00:00:00.000Z';
const child = { id: 'c1', fullName: 'Asha Rao', dob: '2016-01-01', gender: 'F', skidsRegNo: 'SK-1' } as unknown as ParentChildSummary;
const base = { childId: 'c1', priceInrPaise: 99900 } as const;

describe('parent Visa records', () => {
  it('keeps an older Gold-only response working', () => {
    const visa: GoldVisaStatusResponse = { ...base, goldVisaActive: true, card: { code: 'SKV-G-2026-000001-5', issuedAt: past, expiresAt: future } };
    expect(activeVisaRecords(visa).map((v) => v.tier)).toEqual(['gold']);
    expect(toBundle(child, null, visa).access.full).toBe(true);
  });

  it('shows Green and Blue cards without unlocking the full Life Record', () => {
    const visa: GoldVisaStatusResponse = {
      ...base, goldVisaActive: false, card: null,
      visas: [
        { tier: 'green', cardNumber: 'SKV-N-2026-000002-1', status: 'active', issuedAt: past, expiresAt: future },
        { tier: 'blue', cardNumber: 'SKV-B-2026-000003-2', status: 'active', issuedAt: past, expiresAt: future, referralClinic: 'SKIDS Clinic' },
        { tier: 'green', cardNumber: 'SKV-N-2020-000004-3', status: 'active', issuedAt: past, expiresAt: past },
      ],
    };
    expect(activeVisaRecords(visa).map((v) => v.cardNumber)).toEqual(['SKV-B-2026-000003-2', 'SKV-N-2026-000002-1']);
    const bundle = toBundle(child, null, visa);
    expect(bundle.access.full).toBe(false);
    expect(bundle.visa?.name).toBe('Blue Visa');
    expect(bundle.visa?.partner).toBe('SKIDS Clinic');
    expect(bundle.visa?.tiers?.map((t) => t.unlocks?.lifeRecord)).toEqual([false, false]);
  });

  it('puts Gold first when it coexists with Green', () => {
    const visa: GoldVisaStatusResponse = {
      ...base, goldVisaActive: true, card: { code: 'SKV-G-2026-000005-4', issuedAt: past, expiresAt: future },
      visas: [
        { tier: 'green', cardNumber: 'SKV-N-2026-000006-5', status: 'active', issuedAt: past, expiresAt: future },
        { tier: 'gold', cardNumber: 'SKV-G-2026-000005-4', status: 'active', issuedAt: past, expiresAt: future },
      ],
    };
    const bundle = toBundle(child, null, visa);
    expect(bundle.visa?.name).toBe('Gold Visa');
    expect(bundle.access.full).toBe(true);
  });
});
