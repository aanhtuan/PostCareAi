import { Badge, type BadgeProps } from '@mantine/core';
import type { Icon } from '@tabler/icons-react';
import type { ReactNode } from 'react';

import type { AlertOutcome, AlertStatus, Priority } from '../api/types';
import { vi } from '../i18n/vi';
import { ALERT_STATUS_TONE, PRIORITY_ICON, PRIORITY_TONE, toneBadgeStyle, type Tone } from './tone';

type ToneBadgeProps = Omit<BadgeProps, 'color' | 'variant'> & {
  tone: Tone;
  icon?: Icon;
  /** Nền đặc màu tông (chỉ dùng cho ưu tiên cao). */
  solid?: boolean;
  role?: string;
  title?: string;
  children: ReactNode;
};

/** Badge màu theo nghĩa: nền tint nhạt, chữ đậm đạt tương phản AA. */
export function ToneBadge({
  tone,
  icon: IconCmp,
  solid = false,
  children,
  style,
  ...rest
}: ToneBadgeProps) {
  return (
    <Badge
      data-tone={tone}
      variant="light"
      leftSection={IconCmp ? <IconCmp size={13} stroke={2} /> : undefined}
      {...rest}
      style={{
        ...(solid ? { '--badge-bg': 'var(--tone)', '--badge-color': '#fff' } : toneBadgeStyle()),
        ...(style as object),
      }}
    >
      {children}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <ToneBadge
      tone={PRIORITY_TONE[priority]}
      icon={PRIORITY_ICON[priority]}
      solid={priority === 'HIGH'}
    >
      {vi.priority[priority]}
    </ToneBadge>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  return (
    <Badge
      variant="dot"
      color={ALERT_STATUS_TONE[status]}
      c="var(--pc-ink)"
      styles={{ root: { borderColor: 'var(--pc-border)', background: 'rgba(255, 255, 255, 0.6)' } }}
    >
      {vi.alertStatus[status]}
    </Badge>
  );
}

export function OutcomeText({ outcome }: { outcome: AlertOutcome | null | undefined }) {
  return <>{outcome ? vi.outcome[outcome] : vi.alerts.noOutcome}</>;
}
