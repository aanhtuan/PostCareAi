import { Anchor, Card, Grid, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import {
  IconBed,
  IconBellRinging,
  IconChecklist,
  IconHistory,
  IconHandStop,
  IconVideoOff,
} from '@tabler/icons-react';
import { Link } from 'react-router';

import { useAlerts, useEvents, useOverview } from '../../api/hooks';
import type { AlertOut, EventOut, OverviewBedOut, ShiftOut } from '../../api/types';
import { AlertActions } from '../../components/AlertActions';
import { AlertStatusBadge, PriorityBadge } from '../../components/Badges';
import { EmptyState, ErrorState } from '../../components/EmptyState';
import { OverviewSkeleton } from '../../components/Skeletons';
import { PageHeader, SectionTitle } from '../../components/PageHeader';
import { StatStrip } from '../../components/StatStrip';
import { EVENT_ICON, PRIORITY_TONE } from '../../components/tone';
import { fmt, vi } from '../../i18n/vi';
import { formatHm, shortClock } from '../../utils/time';
import { BedCard } from './BedCard';
import { bedCardStatus, sortBedsByAttention } from './bedCardStatus';

const RECENT_LIMIT = 10; // F21 R6 (giả định hằng số UI)

function shiftLabel(shift: ShiftOut | null | undefined): string {
  if (!shift) return vi.shift.none;
  return fmt(vi.shift.label, {
    start: shortClock(shift.start_time),
    end: shortClock(shift.end_time),
  });
}

function statusOf(b: OverviewBedOut) {
  return bedCardStatus({
    hasSession: b.session !== null,
    paused: b.session?.paused_at != null,
    pendingCount: b.pending_alert_count,
    acknowledgedCount: b.acknowledged_alert_count,
    bodyState: b.state?.body_state ?? null,
    cameraOffline: b.camera?.status === 'OFFLINE',
  });
}

function AttentionEvents({ alerts }: { alerts: AlertOut[] }) {
  return (
    <Card h="100%">
      <SectionTitle
        icon={<IconHandStop size={20} stroke={1.75} />}
        right={
          <Anchor component={Link} to="/alerts" size="sm" fw={500}>
            {vi.overview.seeAll}
          </Anchor>
        }
      >
        {vi.overview.attention}
      </SectionTitle>
      {alerts.length === 0 ? (
        <EmptyState
          compact
          icon={IconChecklist}
          tone="green"
          message={vi.overview.noAttention}
          hint={vi.overview.noAttentionHint}
        />
      ) : (
        <Stack gap={0}>
          {alerts.map((a, i) => {
            const Ico = EVENT_ICON[a.event.code];
            return (
              <Group
                key={a.id}
                gap="md"
                wrap="nowrap"
                align="flex-start"
                py="sm"
                px="xs"
                mx={-8}
                className="pc-row-hover"
                style={i > 0 ? { borderTop: '1px solid var(--pc-border)' } : undefined}
              >
                <span
                  className="pc-tile"
                  data-tone={PRIORITY_TONE[a.event.priority]}
                  style={{ width: 36, height: 36 }}
                  aria-hidden
                >
                  <Ico size={20} stroke={1.75} />
                </span>
                <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
                  <Group gap="xs" justify="space-between" wrap="wrap">
                    <Text fw={600} className="pc-num">
                      {formatHm(a.event.occurred_at)} -{' '}
                      {fmt(vi.bed.title, { code: a.bed?.code ?? '' })}
                    </Text>
                    <PriorityBadge priority={a.event.priority} />
                  </Group>
                  <Text size="sm">{vi.event[a.event.code]}</Text>
                  <Group gap="xs">
                    <Text size="sm" c="dimmed">
                      {vi.overview.status}
                    </Text>
                    <AlertStatusBadge status={a.status} />
                    {a.acknowledged_by && (
                      <Text size="sm" c="dimmed">
                        ({a.acknowledged_by.full_name})
                      </Text>
                    )}
                  </Group>
                  {a.status === 'PENDING' && <AlertActions alert={a} compact />}
                </Stack>
              </Group>
            );
          })}
        </Stack>
      )}
    </Card>
  );
}

function RecentActivity({ events }: { events: EventOut[] }) {
  return (
    <Card h="100%">
      <SectionTitle icon={<IconHistory size={20} stroke={1.75} />}>
        {vi.overview.recent}
      </SectionTitle>
      {events.length === 0 ? (
        <EmptyState compact icon={IconHistory} message={vi.overview.noRecent} />
      ) : (
        <Stack gap="sm" className="pc-timeline">
          {events.map((e) => {
            const Ico = EVENT_ICON[e.code];
            return (
              <Group key={e.id} gap="xs" wrap="nowrap" pos="relative" align="flex-start">
                <span className="pc-timeline-dot" data-tone={PRIORITY_TONE[e.priority]} aria-hidden>
                  <Ico size={12} stroke={2} />
                </span>
                <Text size="sm" c="dimmed" className="pc-num" style={{ flex: 'none' }}>
                  {formatHm(e.occurred_at)}
                </Text>
                <Text size="sm" fw={600} style={{ flex: 'none' }}>
                  {e.bed_code}
                </Text>
                <Text size="sm">· {vi.event[e.code]}</Text>
              </Group>
            );
          })}
        </Stack>
      )}
    </Card>
  );
}

export function OverviewPage() {
  const overview = useOverview();
  const attention = useAlerts({ status: ['PENDING', 'ACKNOWLEDGED'], limit: 20 });
  const recent = useEvents({ limit: RECENT_LIMIT });

  if (overview.isPending) return <OverviewSkeleton />;
  if (overview.isError && !overview.data) return <ErrorState message={vi.common.loadError} />;
  const data = overview.data;
  const beds = data?.beds ?? [];
  const sorted = sortBedsByAttention(beds, (b) => ({
    status: statusOf(b),
    maxPriority: b.max_open_priority,
  }));
  const monitoring = beds.filter((b) => b.session && !b.session.paused_at).length;
  const pending = beds.reduce((n, b) => n + b.pending_alert_count, 0);
  const acknowledged = beds.reduce((n, b) => n + b.acknowledged_alert_count, 0);
  const offline = beds.filter((b) => b.camera?.status === 'OFFLINE').length;

  return (
    <Stack gap="lg">
      <PageHeader title={vi.overview.title} description={shiftLabel(data?.current_shift)} />
      <StatStrip
        items={[
          { label: vi.overview.statMonitoring, value: monitoring, icon: IconBed, tone: 'brand' },
          { label: vi.overview.statPending, value: pending, icon: IconBellRinging, tone: 'red' },
          {
            label: vi.overview.statAcknowledged,
            value: acknowledged,
            icon: IconHandStop,
            tone: 'orange',
          },
          { label: vi.overview.statOffline, value: offline, icon: IconVideoOff, tone: 'gray' },
        ]}
      />
      <Stack gap="sm">
        <Title order={3}>{vi.overview.bedsTitle}</Title>
        {sorted.length ? (
          <SimpleGrid cols={{ base: 1, sm: 2, xl: 3 }} spacing="lg" className="pc-stagger">
            {sorted.map((b) => (
              <BedCard key={b.bed_id} bed={b} />
            ))}
          </SimpleGrid>
        ) : (
          <Card>
            <EmptyState icon={IconBed} message={vi.overview.noBeds} hint={vi.overview.noBedsHint} />
          </Card>
        )}
      </Stack>
      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, md: 7 }}>
          <AttentionEvents alerts={attention.data?.items ?? []} />
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 5 }}>
          <RecentActivity events={recent.data?.items ?? []} />
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
