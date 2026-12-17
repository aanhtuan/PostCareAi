import { describe, expect, it } from 'vitest';

import type { AlertOut, Priority } from '../../api/types';
import { T, acknowledged, makeAlert } from '../../test/alertFixtures';
import { groupAlerts, sortAlerts } from './sortAlerts';

function withPriority(a: AlertOut, priority: Priority, occurred_at = T): AlertOut {
  return { ...a, event: { ...a.event, priority, occurred_at } };
}

// F39 R6: trong nhóm trạng thái, ưu tiên cao trước rồi mới nhất trước.
describe('sortAlerts', () => {
  it('puts high priority first within the same status, then newest first', () => {
    const items = [
      withPriority(makeAlert(1), 'MEDIUM', '2026-10-12T07:50:00Z'),
      withPriority(makeAlert(2), 'HIGH', '2026-10-12T07:30:00Z'),
      withPriority(makeAlert(3), 'HIGH', '2026-10-12T07:40:00Z'),
    ];
    expect(sortAlerts(items).map((a) => a.id)).toEqual([3, 2, 1]);
  });

  it('never moves a resolved high alert above a pending medium alert', () => {
    const items = [
      withPriority(makeAlert(1, { status: 'RESOLVED' }), 'HIGH'),
      withPriority(acknowledged(2), 'HIGH'),
      withPriority(makeAlert(3), 'MEDIUM'),
    ];
    expect(sortAlerts(items).map((a) => a.id)).toEqual([3, 2, 1]);
  });

  it('does not mutate the input', () => {
    const items = [withPriority(makeAlert(1), 'MEDIUM'), withPriority(makeAlert(2), 'HIGH')];
    sortAlerts(items);
    expect(items.map((a) => a.id)).toEqual([1, 2]);
  });
});

describe('groupAlerts', () => {
  it('groups by status in API order and skips empty groups', () => {
    const groups = groupAlerts([
      makeAlert(1, { status: 'RESOLVED' }),
      makeAlert(2),
      makeAlert(3, { status: 'RESOLVED' }),
    ]);
    expect(groups.map((g) => [g.status, g.items.length])).toEqual([
      ['PENDING', 1],
      ['RESOLVED', 2],
    ]);
  });
});
