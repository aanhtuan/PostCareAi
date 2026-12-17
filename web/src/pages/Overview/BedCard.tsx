import { Card, Divider, Group, Stack, Text } from '@mantine/core';
import { IconBellRinging, IconMapPin, IconPlayerPause, IconUser } from '@tabler/icons-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import type { OverviewBedOut } from '../../api/types';
import { PriorityBadge, ToneBadge } from '../../components/Badges';
import { RestStatusBadge } from '../../components/RestStatusBadge';
import { BODY_STATE_ICON, CAMERA_ICON, CAMERA_TONE } from '../../components/tone';
import { fmt, vi } from '../../i18n/vi';
import { bedCardStatus, bedCardTone } from './bedCardStatus';

export function BedCard({ bed }: { bed: OverviewBedOut }) {
  const navigate = useNavigate();
  const status = bedCardStatus({
    hasSession: bed.session !== null,
    paused: bed.session?.paused_at != null,
    pendingCount: bed.pending_alert_count,
    acknowledgedCount: bed.acknowledged_alert_count,
    bodyState: bed.state?.body_state ?? null,
    cameraOffline: bed.camera?.status === 'OFFLINE',
  });
  const tone = bedCardTone(status, bed.max_open_priority);
  const high = status === 'NEW_ALERT' && bed.max_open_priority === 'HIGH';
  // Nhấn mạnh một lần khi số cảnh báo chờ tăng so với lúc mở trang (không nháy khi tải trang).
  const [initialPending] = useState(bed.pending_alert_count);
  const flash = bed.pending_alert_count > initialPending;
  const open = () => navigate(`/beds/${bed.bed_id}/live`);

  const camStatus = bed.camera?.status;
  const CamIcon = camStatus ? CAMERA_ICON[camStatus] : CAMERA_ICON.UNKNOWN;
  const cameraLabel = camStatus ? vi.cameraStatus[camStatus] : vi.camera.notAssigned;
  const bodyState = bed.state?.body_state ?? 'NO_OBSERVATION';
  const showState = bed.session && status !== 'PAUSED';
  const BodyIcon = status === 'PAUSED' ? IconPlayerPause : BODY_STATE_ICON[bodyState];
  const tileTone = !showState || bodyState === 'NO_OBSERVATION' ? 'gray' : tone;

  return (
    <Card
      padding="lg"
      role="button"
      tabIndex={0}
      aria-label={`${fmt(vi.bed.title, { code: bed.code })} - ${vi.bedCard.openLive}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter') open();
      }}
      className="pc-interactive pc-rail pc-bed-card"
      data-tone={tone}
      data-status={status}
      style={
        high ? { borderColor: 'var(--pc-red)', boxShadow: '0 0 0 1px var(--pc-red)' } : undefined
      }
    >
      {flash && <span key={bed.pending_alert_count} className="pc-flash-ring" aria-hidden />}
      <Stack gap="md">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Stack gap={4}>
            <Text fw={700} size="xl" lh={1.2}>
              {fmt(vi.bed.title, { code: bed.code })}
            </Text>
            <Group gap="md" c="dimmed" wrap="wrap" style={{ rowGap: 2 }}>
              <Group gap={4} wrap="nowrap">
                <IconMapPin size={15} stroke={1.75} aria-hidden />
                <Text size="sm" c="dimmed">
                  {bed.area}
                </Text>
              </Group>
              {bed.session && (
                <Group gap={4} wrap="nowrap">
                  <IconUser size={15} stroke={1.75} aria-hidden />
                  <Text size="sm" c="dimmed">
                    {fmt(vi.bedCard.patient, { code: bed.session.patient_code })}
                  </Text>
                </Group>
              )}
            </Group>
          </Stack>
          <ToneBadge tone={tone} solid={high} size="lg" style={{ flex: 'none' }}>
            {vi.bedCard[status]}
          </ToneBadge>
        </Group>

        {bed.session && (
          <Group gap="md" wrap="nowrap" align="center">
            <span
              className="pc-tile"
              data-tone={tileTone}
              style={{ width: 56, height: 56, borderRadius: 12 }}
              aria-hidden
            >
              <BodyIcon size={30} stroke={1.75} />
            </span>
            {showState ? (
              <Stack gap={2} style={{ minWidth: 0 }}>
                <Text size="xs" c="dimmed">
                  {vi.bedCard.bodyState}
                </Text>
                <Text fw={600} size="lg" lh={1.3}>
                  {vi.bodyState[bodyState]}
                </Text>
                <Text size="sm" c="dimmed">
                  {vi.bedCard.quality}:{' '}
                  {bed.state ? vi.quality[bed.state.observation_quality] : vi.common.none}
                </Text>
              </Stack>
            ) : (
              <Text size="sm" c="dimmed">
                {vi.bedCard.pausedHint}
              </Text>
            )}
          </Group>
        )}

        {showState && bed.state && (
          <Group gap="xs">
            <Text size="sm" c="dimmed">
              {vi.bedCard.rest}
            </Text>
            <RestStatusBadge status={bed.state.rest_status} />
          </Group>
        )}

        <Divider color="var(--pc-border)" />

        <Group justify="space-between" wrap="wrap" gap="xs">
          {showState ? (
            <Group gap={8} wrap="wrap">
              <IconBellRinging
                size={18}
                stroke={1.75}
                color={bed.pending_alert_count > 0 ? 'var(--tone-ink)' : 'var(--pc-muted)'}
                aria-hidden
              />
              <Text size="sm" c="dimmed">
                {vi.bedCard.pending}
              </Text>
              <Text size="sm" fw={700} className="pc-num">
                {bed.pending_alert_count}
              </Text>
              {bed.max_open_priority && <PriorityBadge priority={bed.max_open_priority} />}
            </Group>
          ) : (
            <span />
          )}
          <Group
            gap={6}
            wrap="nowrap"
            data-tone={camStatus ? CAMERA_TONE[camStatus] : 'gray'}
            style={{ color: 'var(--tone-ink)' }}
          >
            <CamIcon size={16} stroke={1.75} aria-hidden />
            <Text size="xs" c="inherit">
              {cameraLabel}
            </Text>
          </Group>
        </Group>
      </Stack>
    </Card>
  );
}
