// Ánh xạ trạng thái thẻ giường theo A12 (qa-decisions.md), hàm thuần để test riêng (F21 R2).
import type { BodyState, Priority } from '../../api/types';

export type BedCardStatus = 'NOT_MONITORED' | 'NEW_ALERT' | 'PAUSED' | 'NEEDS_CHECK' | 'MONITORING';

export type BedCardInput = {
  hasSession: boolean;
  /** Phiên đang tạm dừng thu hình (F04 R19; ghi chú F21). */
  paused: boolean;
  pendingCount: number;
  acknowledgedCount: number;
  /** null = chưa nhận trạng thái nào từ worker. */
  bodyState: BodyState | null;
  /** Camera mất kết nối (F06). */
  cameraOffline: boolean;
};

export function bedCardStatus(input: BedCardInput): BedCardStatus {
  // Giường không có phiên mở: không áp dụng A12 (giả định F21).
  if (!input.hasSession) return 'NOT_MONITORED';
  if (input.pendingCount > 0) return 'NEW_ALERT';
  // Tạm dừng thu hình: hệ thống không quan sát, không hiện như đang theo dõi (F09 giả định; PRD US07).
  if (input.paused) return 'PAUSED';
  // Chưa nhận trạng thái được coi như không đủ dữ liệu quan sát (giả định, PRD US07):
  // không có dữ liệu không có nghĩa là an toàn. Camera mất kết nối cũng vậy, kể cả khi
  // trạng thái trong bộ nhớ chưa kịp chuyển sang NO_OBSERVATION (F09 review, phòng thủ thêm).
  if (
    input.cameraOffline ||
    input.acknowledgedCount > 0 ||
    input.bodyState === 'NO_OBSERVATION' ||
    input.bodyState === null
  ) {
    return 'NEEDS_CHECK';
  }
  return 'MONITORING';
}

/** Tông màu thẻ (F39): cảnh báo mới đỏ nếu có ưu tiên cao, còn lại cam. */
export function bedCardTone(
  status: BedCardStatus,
  maxPriority: Priority | null | undefined,
): 'red' | 'orange' | 'green' | 'gray' {
  if (status === 'NEW_ALERT') return maxPriority === 'HIGH' ? 'red' : 'orange';
  if (status === 'NEEDS_CHECK') return 'orange';
  if (status === 'MONITORING') return 'green';
  return 'gray';
}

const STATUS_RANK: Record<BedCardStatus, number> = {
  NEW_ALERT: 1,
  NEEDS_CHECK: 2,
  MONITORING: 3,
  PAUSED: 4,
  NOT_MONITORED: 5,
};

/**
 * Thứ tự thẻ giường theo mức cần chú ý (F39 R5): cảnh báo mới ưu tiên cao → cảnh báo mới →
 * cần kiểm tra → đang theo dõi → tạm dừng → chưa theo dõi; cùng nhóm theo mã giường.
 */
export function sortBedsByAttention<T extends { code: string }>(
  beds: T[],
  rank: (bed: T) => { status: BedCardStatus; maxPriority: Priority | null | undefined },
): T[] {
  const key = (b: T) => {
    const { status, maxPriority } = rank(b);
    if (status === 'NEW_ALERT' && maxPriority === 'HIGH') return 0;
    return STATUS_RANK[status];
  };
  return [...beds].sort(
    (a, b) => key(a) - key(b) || a.code.localeCompare(b.code, 'vi', { numeric: true }),
  );
}
