// Thứ tự hiển thị trang Cảnh báo (F39 R6): giữ nhóm trạng thái như API trả về
// (chờ tiếp nhận → đã tiếp nhận → đã xử lý), trong nhóm ưu tiên cao trước rồi mới nhất trước.
// Chỉ sắp lại trong trang đã tải, không đổi thứ tự API.
import type { AlertOut, AlertStatus, Priority } from '../../api/types';

const STATUS_RANK: Record<AlertStatus, number> = { PENDING: 0, ACKNOWLEDGED: 1, RESOLVED: 2 };
const PRIORITY_RANK: Record<Priority, number> = { HIGH: 0, MEDIUM: 1, INFO: 2, LOG: 3 };

export function sortAlerts(items: AlertOut[]): AlertOut[] {
  return [...items].sort(
    (a, b) =>
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      PRIORITY_RANK[a.event.priority] - PRIORITY_RANK[b.event.priority] ||
      Date.parse(b.event.occurred_at) - Date.parse(a.event.occurred_at) ||
      b.id - a.id,
  );
}

export type AlertGroup = { status: AlertStatus; items: AlertOut[] };

export function groupAlerts(items: AlertOut[]): AlertGroup[] {
  const groups: AlertGroup[] = [];
  for (const a of sortAlerts(items)) {
    const last = groups.at(-1);
    if (last && last.status === a.status) last.items.push(a);
    else groups.push({ status: a.status, items: [a] });
  }
  return groups;
}
