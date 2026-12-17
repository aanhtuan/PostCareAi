import type { RestStatus } from '../api/types';
import { vi } from '../i18n/vi';
import { ToneBadge } from './Badges';
import type { Tone } from './tone';

// F27: trạng thái tham khảo, không phải phân loại giấc ngủ; không tạo cảnh báo.
const REST_TONE: Record<RestStatus, Tone> = {
  RESTING: 'brand',
  ACTIVE: 'green',
  UNKNOWN: 'gray',
};

export function RestStatusBadge({ status }: { status: RestStatus }) {
  return <ToneBadge tone={REST_TONE[status]}>{vi.rest[status]}</ToneBadge>;
}
