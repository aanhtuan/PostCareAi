import { Card, Group, Stack, Text } from '@mantine/core';
import { IconClockHour4, IconUser } from '@tabler/icons-react';

import type { AlertOut } from '../api/types';
import { fmt, vi } from '../i18n/vi';
import { formatTime } from '../utils/time';
import { AlertActions } from './AlertActions';
import { AlertStatusBadge, OutcomeText, PriorityBadge } from './Badges';
import { EVENT_ICON, PRIORITY_TONE } from './tone';

type Props = {
  alert: AlertOut;
  onDetail: () => void;
  /** Cảnh báo vừa đến khi đang mở trang: nhấn mạnh một lần. */
  isNew?: boolean;
};

export function AlertCard({ alert, onDetail, isNew = false }: Props) {
  const open = alert.status !== 'RESOLVED';
  const tone = PRIORITY_TONE[alert.event.priority];
  const high = alert.event.priority === 'HIGH' && open;
  const Ico = EVENT_ICON[alert.event.code];
  return (
    <Card
      padding="md"
      data-priority={alert.event.priority}
      data-tone={open ? tone : 'gray'}
      data-highlight={high ? 'high' : undefined}
      className={open ? 'pc-rail pc-hover-shadow' : 'pc-hover-shadow'}
      bg={open ? undefined : 'var(--pc-surface)'}
      style={high ? { borderColor: 'var(--pc-red)' } : undefined}
      pl={open ? 20 : undefined}
    >
      {isNew && <span className="pc-flash-ring" aria-hidden />}
      <Group gap="md" wrap="nowrap" align="flex-start">
        <span
          className="pc-tile"
          data-tone={open ? tone : 'gray'}
          style={{ width: 40, height: 40 }}
          aria-hidden
        >
          <Ico size={22} stroke={1.75} />
        </span>
        <Stack gap={8} style={{ flex: 1, minWidth: 0 }}>
          <Group justify="space-between" wrap="wrap" gap="xs" align="flex-start">
            <Text fw={600} size="lg" lh={1.3}>
              {fmt(vi.alerts.heading, {
                bed: alert.bed?.code ?? vi.common.none,
                title: vi.alertTitle[alert.event.priority],
              })}
            </Text>
            <Group gap="xs">
              <PriorityBadge priority={alert.event.priority} />
              <AlertStatusBadge status={alert.status} />
            </Group>
          </Group>
          <Text>
            {fmt(vi.alerts.sentence, {
              event: vi.event[alert.event.code],
              time: formatTime(alert.event.occurred_at),
            })}
          </Text>
          <Group gap="lg" style={{ rowGap: 4 }}>
            {alert.session && (
              <Group gap={4} wrap="nowrap" c="dimmed">
                <IconUser size={15} stroke={1.75} aria-hidden />
                <Text size="sm" c="dimmed">
                  {fmt(vi.bedCard.patient, { code: alert.session.patient_code })}
                </Text>
              </Group>
            )}
            {alert.acknowledged_by && alert.acknowledged_at && (
              <Group gap={4} wrap="nowrap" c="dimmed">
                <IconClockHour4 size={15} stroke={1.75} aria-hidden />
                <Text size="sm" c="dimmed">
                  {vi.alerts.acknowledgedBy}:{' '}
                  {fmt(vi.alerts.personAt, {
                    name: alert.acknowledged_by.full_name,
                    time: formatTime(alert.acknowledged_at),
                  })}
                </Text>
              </Group>
            )}
            {alert.status !== 'PENDING' && (
              <Text size="sm" c="dimmed">
                {vi.alerts.outcomeLabel}: <OutcomeText outcome={alert.outcome} />
              </Text>
            )}
          </Group>
          <AlertActions alert={alert} onDetail={onDetail} />
        </Stack>
      </Group>
    </Card>
  );
}
