import { describe, expect, it } from 'vitest';

import {
  bedCardStatus,
  bedCardTone,
  sortBedsByAttention,
  type BedCardInput,
  type BedCardStatus,
} from './bedCardStatus';

const base: BedCardInput = {
  hasSession: true,
  paused: false,
  cameraOffline: false,
  pendingCount: 0,
  acknowledgedCount: 0,
  bodyState: 'LYING',
};

describe('bedCardStatus (A12)', () => {
  it('pending alert gives Cảnh báo mới', () => {
    expect(bedCardStatus({ ...base, pendingCount: 1 })).toBe('NEW_ALERT');
  });

  it('pending wins over acknowledged and no observation', () => {
    expect(
      bedCardStatus({
        ...base,
        pendingCount: 2,
        acknowledgedCount: 1,
        bodyState: 'NO_OBSERVATION',
      }),
    ).toBe('NEW_ALERT');
  });

  it('acknowledged open alert gives Cần kiểm tra', () => {
    expect(bedCardStatus({ ...base, acknowledgedCount: 1 })).toBe('NEEDS_CHECK');
  });

  it('no observation gives Cần kiểm tra', () => {
    expect(bedCardStatus({ ...base, bodyState: 'NO_OBSERVATION' })).toBe('NEEDS_CHECK');
  });

  it('missing state is treated as no observation', () => {
    expect(bedCardStatus({ ...base, bodyState: null })).toBe('NEEDS_CHECK');
  });

  it('otherwise Đang theo dõi (resolved alerts are not counted)', () => {
    for (const s of ['LYING', 'SITTING', 'OUT_OF_BED'] as const) {
      expect(bedCardStatus({ ...base, bodyState: s })).toBe('MONITORING');
    }
  });

  it('bed without session is Không theo dõi, not Đang theo dõi', () => {
    expect(bedCardStatus({ ...base, hasSession: false, pendingCount: 3 })).toBe('NOT_MONITORED');
  });

  it('paused session gives Đang tạm dừng thu hình, not Đang theo dõi', () => {
    expect(bedCardStatus({ ...base, paused: true })).toBe('PAUSED');
    expect(bedCardStatus({ ...base, paused: true, bodyState: null })).toBe('PAUSED');
    expect(bedCardStatus({ ...base, paused: true, acknowledgedCount: 1 })).toBe('PAUSED');
  });

  it('pending alert still wins over paused', () => {
    expect(bedCardStatus({ ...base, paused: true, pendingCount: 1 })).toBe('NEW_ALERT');
  });

  it('camera offline gives Cần kiểm tra even with a stale state', () => {
    expect(bedCardStatus({ ...base, cameraOffline: true })).toBe('NEEDS_CHECK');
  });

  it('pending alert still wins over camera offline', () => {
    expect(bedCardStatus({ ...base, cameraOffline: true, pendingCount: 1 })).toBe('NEW_ALERT');
  });
});

// F39 R5: thứ tự thẻ giường theo mức cần chú ý.
describe('sortBedsByAttention', () => {
  type B = { code: string; status: BedCardStatus; max: 'HIGH' | 'MEDIUM' | null };
  const rank = (b: B) => ({ status: b.status, maxPriority: b.max });

  it('puts high-priority new alerts first, then by attention, then by code', () => {
    const beds: B[] = [
      { code: 'A01', status: 'MONITORING', max: null },
      { code: 'A02', status: 'NOT_MONITORED', max: null },
      { code: 'A03', status: 'NEW_ALERT', max: 'MEDIUM' },
      { code: 'A04', status: 'NEEDS_CHECK', max: null },
      { code: 'A05', status: 'NEW_ALERT', max: 'HIGH' },
      { code: 'A06', status: 'PAUSED', max: null },
      { code: 'A10', status: 'MONITORING', max: null },
    ];
    expect(sortBedsByAttention(beds, rank).map((b) => b.code)).toEqual([
      'A05',
      'A03',
      'A04',
      'A01',
      'A10',
      'A06',
      'A02',
    ]);
  });

  it('keeps code order when every bed has the same status and does not mutate input', () => {
    const beds: B[] = [
      { code: 'A10', status: 'MONITORING', max: null },
      { code: 'A02', status: 'MONITORING', max: null },
    ];
    expect(sortBedsByAttention(beds, rank).map((b) => b.code)).toEqual(['A02', 'A10']);
    expect(beds[0].code).toBe('A10');
  });

  it('a high max priority without a pending alert does not jump ahead', () => {
    const beds: B[] = [
      { code: 'A01', status: 'NEEDS_CHECK', max: null },
      { code: 'A02', status: 'MONITORING', max: 'HIGH' },
    ];
    expect(sortBedsByAttention(beds, rank).map((b) => b.code)).toEqual(['A01', 'A02']);
  });
});

describe('bedCardTone', () => {
  it('maps status to a meaningful tone', () => {
    expect(bedCardTone('NEW_ALERT', 'HIGH')).toBe('red');
    expect(bedCardTone('NEW_ALERT', 'MEDIUM')).toBe('orange');
    expect(bedCardTone('NEEDS_CHECK', null)).toBe('orange');
    expect(bedCardTone('MONITORING', null)).toBe('green');
    expect(bedCardTone('PAUSED', null)).toBe('gray');
    expect(bedCardTone('NOT_MONITORED', null)).toBe('gray');
  });
});
