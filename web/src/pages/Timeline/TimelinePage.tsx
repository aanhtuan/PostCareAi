import {
  Button,
  Card,
  Divider,
  Group,
  MultiSelect,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import {
  IconArrowsExchange,
  IconBed,
  IconCalendarTime,
  IconChevronDown,
  IconCircleCheck,
  IconClipboardCheck,
  IconFilter,
  IconHandStop,
  IconHistory,
  IconPlayerPause,
  IconPlayerPlay,
  IconUserCheck,
  type Icon,
} from '@tabler/icons-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useBeds, useSessions, useTimeline, type TimelineFilter } from '../../api/hooks';
import { PRIORITIES, type Priority, type TimelineItemOut } from '../../api/types';
import { AlertActions } from '../../components/AlertActions';
import { AlertStatusBadge, OutcomeText, PriorityBadge } from '../../components/Badges';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { ListSkeleton } from '../../components/Skeletons';
import { EVENT_ICON, PRIORITY_TONE, type Tone } from '../../components/tone';
import { fmt, vi } from '../../i18n/vi';
import { bedOptionLabel } from '../../utils/bedLabel';
import {
  formatDate,
  formatDateTime,
  formatTime,
  fromLocalInput,
  toLocalInput,
} from '../../utils/time';

const RANGE = 'range';

function itemText(item: TimelineItemOut): string {
  const name = item.actor?.full_name ?? vi.timeline.system;
  switch (item.action) {
    case 'alert.acknowledge':
      return fmt(vi.timeline.acknowledge, { name });
    case 'alert.outcome':
      return fmt(vi.timeline.outcome, {
        outcome: item.outcome ? vi.outcome[item.outcome] : vi.alerts.noOutcome,
        name,
      });
    case 'alert.resolve':
      return fmt(vi.timeline.resolve, { name });
    case 'session.transfer':
      return fmt(vi.timeline.transfer, {
        from: item.from_bed_code ?? vi.common.none,
        to: item.bed_code ?? vi.common.none,
        name,
      });
    case 'session.pause':
      return fmt(vi.timeline.pause, { name });
    case 'session.resume':
      return fmt(vi.timeline.resume, { name });
    default:
      return item.code ? vi.event[item.code] : vi.common.none;
  }
}

const ACTION_ICON: Record<string, Icon> = {
  'alert.acknowledge': IconHandStop,
  'alert.outcome': IconClipboardCheck,
  'alert.resolve': IconCircleCheck,
  'session.transfer': IconArrowsExchange,
  'session.pause': IconPlayerPause,
  'session.resume': IconPlayerPlay,
};

function rowIcon(item: TimelineItemOut): { icon: Icon; tone: Tone } {
  if (item.kind === 'event' && item.code) {
    return {
      icon: EVENT_ICON[item.code],
      tone: item.priority ? PRIORITY_TONE[item.priority] : 'gray',
    };
  }
  return { icon: (item.action && ACTION_ICON[item.action]) || IconUserCheck, tone: 'gray' };
}

function TimelineRow({ item }: { item: TimelineItemOut }) {
  const isAction = item.kind !== 'event';
  const { icon: Ico, tone } = rowIcon(item);
  return (
    <Group align="flex-start" wrap="nowrap" pos="relative" py={8} pl={isAction ? 'lg' : 0}>
      <span className="pc-timeline-dot" data-tone={tone} aria-hidden>
        <Ico size={12} stroke={2} />
      </span>
      <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
        <Group gap="xs">
          <Text
            className="pc-num"
            fw={isAction ? 400 : 600}
            size={isAction ? 'sm' : 'md'}
            c={isAction ? 'dimmed' : undefined}
          >
            {fmt(vi.timeline.line, { time: formatTime(item.time), text: itemText(item) })}
          </Text>
          {!isAction && item.priority && <PriorityBadge priority={item.priority} />}
          {isAction && item.note && (
            <Text size="sm" c="dimmed">
              · {item.kind === 'session_action' ? vi.timeline.reason : vi.alerts.note}: {item.note}
            </Text>
          )}
        </Group>
        {!isAction && item.alert && (
          <Group gap="xs">
            <AlertStatusBadge status={item.alert.status} />
            <Text size="sm" c="dimmed">
              {vi.alerts.acknowledgedBy}: {item.alert.acknowledged_by?.full_name ?? vi.common.none}{' '}
              · {vi.alerts.outcomeLabel}: <OutcomeText outcome={item.alert.outcome} />
            </Text>
          </Group>
        )}
        {!isAction && item.alert && item.alert.status !== 'RESOLVED' && (
          <AlertActions
            compact
            alert={{
              id: item.alert.id,
              status: item.alert.status,
              outcome: item.alert.outcome ?? null,
              note: null,
            }}
          />
        )}
      </Stack>
    </Group>
  );
}

export function TimelinePage() {
  const [params] = useSearchParams();
  // Gồm cả giường đã xóa để xem lại lịch sử (F03 R17).
  const beds = useBeds(true);
  const bedList = beds.data ?? [];
  const [bedId, setBedId] = useState<string | null>(params.get('bed'));
  const firstBed = bedList.find((b) => b.is_active) ?? bedList[0];
  const effectiveBed = bedId ?? (firstBed ? String(firstBed.id) : null);
  const sessions = useSessions(
    { bed_id: effectiveBed ? Number(effectiveBed) : undefined, limit: 20 },
    effectiveBed !== null,
  );
  const [mode, setMode] = useState<string | null>(params.get('session'));
  const [from, setFrom] = useState(() => toLocalInput(new Date(Date.now() - 24 * 3600 * 1000)));
  const [to, setTo] = useState('');
  const [priority, setPriority] = useState<Priority[]>([]);

  const sessionItems = sessions.data?.items ?? [];
  const defaultMode = sessionItems.find((s) => s.ended_at === null)?.id;
  const effectiveMode = mode ?? (defaultMode ? String(defaultMode) : RANGE);

  const filter: TimelineFilter | null = useMemo(() => {
    if (!effectiveBed) return null;
    const p = priority.length ? priority : undefined;
    if (effectiveMode !== RANGE)
      return { mode: 'session', session_id: Number(effectiveMode), priority: p };
    return {
      mode: 'range',
      bed_id: Number(effectiveBed),
      from: from ? fromLocalInput(from) : undefined,
      to: to ? fromLocalInput(to) : undefined,
      priority: p,
    };
  }, [effectiveBed, effectiveMode, from, to, priority]);

  const timeline = useTimeline(filter);
  const items = useMemo(() => timeline.data?.pages.flatMap((p) => p.items) ?? [], [timeline.data]);
  const multiDay = new Set(items.map((i) => formatDate(i.time))).size > 1;

  return (
    <Stack gap="lg">
      <PageHeader title={vi.timeline.title} />
      <Card padding="md" className="no-print">
        <Group align="end" gap="md">
          <Select
            label={vi.common.bed}
            data={bedList.map((b) => ({
              value: String(b.id),
              label: bedOptionLabel(b),
            }))}
            value={effectiveBed}
            onChange={(v) => {
              setBedId(v);
              setMode(null);
            }}
            allowDeselect={false}
            leftSection={<IconBed size={16} stroke={1.75} />}
            w={{ base: '100%', sm: 180 }}
          />
          <Select
            label={vi.timeline.session}
            data={[
              ...sessionItems.map((s) => ({
                value: String(s.id),
                label:
                  fmt(vi.timeline.sessionOption, {
                    patient: s.patient_code,
                    time: formatDateTime(s.started_at),
                  }) + (s.ended_at ? '' : ` (${vi.timeline.sessionActive})`),
              })),
              { value: RANGE, label: vi.timeline.byRange },
            ]}
            value={effectiveMode}
            onChange={setMode}
            allowDeselect={false}
            leftSection={<IconHistory size={16} stroke={1.75} />}
            w={{ base: '100%', sm: 340 }}
          />
          {effectiveMode === RANGE && (
            <>
              <TextInput
                type="datetime-local"
                label={vi.common.from}
                value={from}
                leftSection={<IconCalendarTime size={16} stroke={1.75} />}
                onChange={(e) => setFrom(e.currentTarget.value)}
                w={{ base: '100%', sm: 'auto' }}
              />
              <TextInput
                type="datetime-local"
                label={vi.common.to}
                value={to}
                leftSection={<IconCalendarTime size={16} stroke={1.75} />}
                onChange={(e) => setTo(e.currentTarget.value)}
                w={{ base: '100%', sm: 'auto' }}
              />
            </>
          )}
          <MultiSelect
            label={vi.timeline.priority}
            placeholder={vi.common.all}
            data={PRIORITIES.map((p) => ({ value: p, label: vi.priority[p] }))}
            value={priority}
            onChange={(v) => setPriority(v as Priority[])}
            leftSection={<IconFilter size={16} stroke={1.75} />}
            clearable
            w={{ base: '100%', sm: 260 }}
          />
        </Group>
      </Card>
      <Card>
        {timeline.isPending && filter ? (
          <ListSkeleton rows={3} />
        ) : items.length === 0 ? (
          <EmptyState icon={IconHistory} message={vi.timeline.empty} hint={vi.timeline.emptyHint} />
        ) : (
          <Stack gap={0} className="pc-timeline">
            {items.map((item, idx) => {
              const day = formatDate(item.time);
              const showDay = multiDay && (idx === 0 || formatDate(items[idx - 1].time) !== day);
              return (
                <div key={`${item.kind}-${item.event_id ?? ''}-${idx}`}>
                  {showDay && (
                    <Divider
                      my="sm"
                      ml={-28}
                      label={
                        <Text size="sm" fw={600} c="dimmed">
                          {day}
                        </Text>
                      }
                      labelPosition="left"
                    />
                  )}
                  <TimelineRow item={item} />
                </div>
              );
            })}
            {timeline.hasNextPage && (
              <Group justify="center" mt="sm" className="no-print">
                <Button
                  variant="default"
                  leftSection={<IconChevronDown size={16} stroke={1.75} />}
                  loading={timeline.isFetchingNextPage}
                  onClick={() => void timeline.fetchNextPage()}
                >
                  {vi.timeline.loadMore}
                </Button>
              </Group>
            )}
          </Stack>
        )}
      </Card>
    </Stack>
  );
}
