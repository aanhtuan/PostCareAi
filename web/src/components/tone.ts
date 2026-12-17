// Ánh xạ trạng thái → tông màu và icon (F39). Màu chỉ mang nghĩa: đỏ ưu tiên cao, cam cần chú ý,
// xanh lá ổn/đã xử lý, xám mất kết nối/không đủ dữ liệu quan sát, xanh bầu trời là màu chính.
import {
  IconActivity,
  IconAlertTriangle,
  IconArmchair,
  IconArrowBarToRight,
  IconArrowBarUp,
  IconBed,
  IconBellRinging,
  IconCircleCheck,
  IconDoorExit,
  IconEyeOff,
  IconInfoCircle,
  IconMan,
  IconMoodSearch,
  IconNotes,
  IconRefresh,
  IconVideo,
  IconVideoOff,
  IconWalk,
  type Icon,
} from '@tabler/icons-react';

import type { AlertStatus, BodyState, CameraStatus, EventCode, Priority } from '../api/types';

export type Tone = 'brand' | 'red' | 'orange' | 'green' | 'gray';

export const PRIORITY_TONE: Record<Priority, Tone> = {
  LOG: 'gray',
  INFO: 'brand',
  MEDIUM: 'orange',
  HIGH: 'red',
};

export const PRIORITY_ICON: Record<Priority, Icon> = {
  LOG: IconNotes,
  INFO: IconInfoCircle,
  MEDIUM: IconAlertTriangle,
  HIGH: IconBellRinging,
};

export const ALERT_STATUS_TONE: Record<AlertStatus, Tone> = {
  PENDING: 'red',
  ACKNOWLEDGED: 'brand',
  RESOLVED: 'green',
};

export const CAMERA_TONE: Record<CameraStatus, Tone> = {
  ONLINE: 'green',
  OFFLINE: 'gray',
  UNKNOWN: 'gray',
};

export const CAMERA_ICON: Record<CameraStatus, Icon> = {
  ONLINE: IconVideo,
  OFFLINE: IconVideoOff,
  UNKNOWN: IconVideo,
};

export const BODY_STATE_ICON: Record<BodyState, Icon> = {
  LYING: IconBed,
  RAISING: IconArrowBarUp,
  SITTING: IconArmchair,
  AT_EDGE: IconArrowBarToRight,
  STANDING: IconMan,
  OUT_OF_BED: IconDoorExit,
  NO_OBSERVATION: IconEyeOff,
};

export const EVENT_ICON: Record<EventCode, Icon> = {
  POSTURE_CHANGE: IconBed,
  SIT_UP: IconArmchair,
  STAND_UP: IconMan,
  BED_EDGE: IconArrowBarToRight,
  BED_EXIT: IconDoorExit,
  RETURN_TO_BED: IconBed,
  ACTIVITY_INCREASED: IconActivity,
  ACTIVITY_LOW_PROLONGED: IconWalk,
  ABNORMAL_MOVEMENT: IconAlertTriangle,
  FACE_ATTENTION: IconMoodSearch,
  OBSERVATION_LOST: IconEyeOff,
  OBSERVATION_RESTORED: IconRefresh,
  CAMERA_OFFLINE: IconVideoOff,
  CAMERA_ONLINE: IconVideo,
};

export const RESOLVED_ICON = IconCircleCheck;

/** Thuộc tính CSS để Mantine Badge lấy màu theo tông (tint nền, chữ đậm đạt AA). */
export function toneBadgeStyle(): Record<string, string> {
  return { '--badge-bg': 'var(--tone-tint)', '--badge-color': 'var(--tone-ink)' };
}
