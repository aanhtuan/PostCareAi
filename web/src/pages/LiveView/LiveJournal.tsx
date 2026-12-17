import { Anchor, Group, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconHistory } from '@tabler/icons-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { OVERVIEW_POLL_MS, useEvents } from '../../api/hooks';
import { AlertDetailModal } from '../../components/AlertDetailModal';
import { AlertStatusBadge, PriorityBadge } from '../../components/Badges';
import { SectionTitle } from '../../components/PageHeader';
import { EVENT_ICON, PRIORITY_TONE } from '../../components/tone';
import { vi } from '../../i18n/vi';
import { formatDateTime, formatTime } from '../../utils/time';

const RECENT_EVENT_LIMIT = 4;

export function LiveJournal({ bedId, sessionId }: { bedId: number; sessionId?: number }) {
  const events = useEvents({ bed_id: bedId, limit: RECENT_EVENT_LIMIT }, OVERVIEW_POLL_MS);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [alertId, setAlertId] = useState<number>();
  const items = events.data?.items ?? [];

  return (
    <>
      <Stack gap={0}>
        <SectionTitle
          icon={<IconHistory size={20} stroke={1.75} />}
          right={
            <Anchor
              size="sm"
              fw={500}
              component={Link}
              to={`/timeline?bed=${bedId}${sessionId === undefined ? '' : `&session=${sessionId}`}`}
            >
              {vi.alerts.openTimeline}
            </Anchor>
          }
        >
          {vi.live.recentJournal}
        </SectionTitle>
        {items.length > 0 ? (
          <Stack
            gap={8}
            mah={320}
            style={{ overflowY: 'auto' }}
            aria-label={vi.live.recentJournal}
            tabIndex={0}
            role="region"
          >
            {items.map((event) => (
              <Stack
                key={event.id}
                gap={0}
                bd="1px solid var(--pc-border)"
                style={{ borderRadius: 8 }}
              >
                <UnstyledButton
                  p="sm"
                  className="pc-row-button"
                  aria-expanded={event.alert_id === null ? expanded === event.id : undefined}
                  onClick={() => {
                    if (event.alert_id !== null) setAlertId(event.alert_id);
                    else setExpanded((id) => (id === event.id ? null : event.id));
                  }}
                >
                  <Group gap="sm" wrap="nowrap" align="flex-start">
                    <span
                      className="pc-tile"
                      data-tone={PRIORITY_TONE[event.priority]}
                      style={{ width: 32, height: 32 }}
                      aria-hidden
                    >
                      {(() => {
                        const Ico = EVENT_ICON[event.code];
                        return <Ico size={18} stroke={1.75} />;
                      })()}
                    </span>
                    <Text
                      component="time"
                      dateTime={event.occurred_at}
                      c="dimmed"
                      size="sm"
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {formatTime(event.occurred_at)}
                    </Text>
                    <Stack gap={4}>
                      <Text size="md" fw={600}>
                        {vi.event[event.code]}
                      </Text>
                      <Group gap={4}>
                        <PriorityBadge priority={event.priority} />
                        {event.alert_status && <AlertStatusBadge status={event.alert_status} />}
                      </Group>
                    </Stack>
                  </Group>
                </UnstyledButton>
                {expanded === event.id && event.alert_id === null && (
                  <Stack gap={2} px="xs" pb="xs" aria-label={vi.live.eventDetails}>
                    <Text c="dimmed" size="xs">
                      {formatDateTime(event.occurred_at)}
                    </Text>
                    <Text size="sm">
                      {vi.bedCard.quality} · {vi.quality[event.observation_quality]}
                    </Text>
                  </Stack>
                )}
              </Stack>
            ))}
          </Stack>
        ) : (
          <Text c="dimmed" size="sm" py="sm">
            {events.isError
              ? vi.common.loadError
              : events.isPending
                ? vi.common.loading
                : vi.live.noEvent}
          </Text>
        )}
      </Stack>
      <AlertDetailModal alertId={alertId} onClose={() => setAlertId(undefined)} />
    </>
  );
}
