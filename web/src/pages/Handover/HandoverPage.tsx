import {
  Button,
  Card,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  IconAlertTriangle,
  IconBed,
  IconCalendar,
  IconCalendarTime,
  IconChecklist,
  IconClockHour4,
  IconPrinter,
} from '@tabler/icons-react';
import { useMemo, useState } from 'react';

import { useHandover, useShifts, type HandoverFilter } from '../../api/hooks';
import type { EventCode } from '../../api/types';
import { AlertStatusBadge, PriorityBadge } from '../../components/Badges';
import { EmptyState, ErrorState } from '../../components/EmptyState';
import { PageHeader, SectionTitle } from '../../components/PageHeader';
import { ListSkeleton } from '../../components/Skeletons';
import { fmt, vi } from '../../i18n/vi';
import {
  formatDate,
  formatDateTime,
  formatTime,
  fromLocalInput,
  shortClock,
  toDateInput,
  toLocalInput,
} from '../../utils/time';
import { currentShiftAndDate } from '../../utils/shift';

export function HandoverPage() {
  const shifts = useShifts();
  const [mode, setMode] = useState<'shift' | 'range'>('shift');
  const [shiftId, setShiftId] = useState<string | null>(null);
  const [date, setDate] = useState<string>('');
  const [from, setFrom] = useState(() => toLocalInput(new Date(Date.now() - 8 * 3600 * 1000)));
  const [to, setTo] = useState(() => toLocalInput(new Date()));

  const current = useMemo(
    () => (shifts.data ? currentShiftAndDate(shifts.data, new Date()) : null),
    [shifts.data],
  );
  const effShift = shiftId ?? (current ? String(current.shift.id) : null);
  const effDate = date || current?.date || toDateInput(new Date());

  const filter: HandoverFilter | null =
    mode === 'shift'
      ? effShift
        ? { shift_id: Number(effShift), date: effDate }
        : null
      : from && to
        ? { from: fromLocalInput(from), to: fromLocalInput(to) }
        : null;
  const handover = useHandover(filter);
  const data = handover.data;
  const shift = shifts.data?.find((s) => String(s.id) === effShift);

  const title =
    mode === 'shift' && shift
      ? fmt(vi.handover.period, {
          name: shift.name,
          start: shortClock(shift.start_time),
          end: shortClock(shift.end_time),
          date: effDate.split('-').reverse().join('/'),
        })
      : data
        ? fmt(vi.handover.range, { from: formatDateTime(data.from), to: formatDateTime(data.to) })
        : '';

  return (
    <Stack gap="lg">
      <PageHeader
        title={vi.handover.title}
        actions={
          <Button
            className="no-print"
            variant="default"
            leftSection={<IconPrinter size={18} stroke={1.75} />}
            onClick={() => window.print()}
          >
            {vi.handover.print}
          </Button>
        }
      />
      <Card padding="md" className="no-print">
        <Group align="end" gap="md">
          <SegmentedControl
            value={mode}
            onChange={(v) => setMode(v as 'shift' | 'range')}
            data={[
              { value: 'shift', label: vi.handover.byShift },
              { value: 'range', label: vi.handover.byRange },
            ]}
          />
          {mode === 'shift' ? (
            <>
              <Select
                label={vi.handover.shift}
                data={(shifts.data ?? []).map((s) => ({
                  value: String(s.id),
                  label: `${s.name} ${shortClock(s.start_time)}–${shortClock(s.end_time)}`,
                }))}
                value={effShift}
                onChange={setShiftId}
                allowDeselect={false}
                leftSection={<IconClockHour4 size={16} stroke={1.75} />}
                w={{ base: '100%', sm: 240 }}
              />
              <TextInput
                type="date"
                label={vi.handover.date}
                leftSection={<IconCalendar size={16} stroke={1.75} />}
                value={effDate}
                onChange={(e) => setDate(e.currentTarget.value)}
              />
            </>
          ) : (
            <>
              <TextInput
                type="datetime-local"
                label={vi.common.from}
                value={from}
                leftSection={<IconCalendarTime size={16} stroke={1.75} />}
                onChange={(e) => setFrom(e.currentTarget.value)}
              />
              <TextInput
                type="datetime-local"
                label={vi.common.to}
                value={to}
                leftSection={<IconCalendarTime size={16} stroke={1.75} />}
                onChange={(e) => setTo(e.currentTarget.value)}
              />
            </>
          )}
        </Group>
      </Card>

      <div className="print-area">
        <Title order={3}>{title}</Title>
        <Text size="xs" c="dimmed" className="print-only">
          {fmt(vi.handover.printedAt, {
            time: `${formatDate(new Date())} ${formatTime(new Date())}`,
          })}
        </Text>
        {handover.isPending && filter ? (
          <ListSkeleton rows={3} />
        ) : handover.isError ? (
          <ErrorState message={handover.error.message} />
        ) : data ? (
          <Stack mt="md" gap="lg">
            <Card>
              <SectionTitle icon={<IconAlertTriangle size={20} stroke={1.75} />}>
                {vi.handover.outstanding}
              </SectionTitle>
              {data.outstanding_alerts.length === 0 ? (
                <EmptyState
                  compact
                  icon={IconChecklist}
                  tone="green"
                  message={vi.handover.noOutstanding}
                />
              ) : (
                <Table.ScrollContainer minWidth={720}>
                  <Table striped stripedColor="var(--pc-surface)" className="pc-table">
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>{vi.common.time}</Table.Th>
                        <Table.Th>{vi.common.bed}</Table.Th>
                        <Table.Th>{vi.alerts.title}</Table.Th>
                        <Table.Th>{vi.alerts.priority}</Table.Th>
                        <Table.Th>{vi.alerts.status}</Table.Th>
                        <Table.Th>{vi.alerts.acknowledgedBy}</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {data.outstanding_alerts.map((a) => (
                        <Table.Tr key={a.id}>
                          <Table.Td className="pc-num">
                            {formatDateTime(a.event.occurred_at)}
                          </Table.Td>
                          <Table.Td fw={600}>{a.bed?.code}</Table.Td>
                          <Table.Td>{vi.event[a.event.code]}</Table.Td>
                          <Table.Td>
                            <PriorityBadge priority={a.event.priority} />
                          </Table.Td>
                          <Table.Td>
                            <AlertStatusBadge status={a.status} />
                          </Table.Td>
                          <Table.Td>{a.acknowledged_by?.full_name ?? vi.common.none}</Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              )}
            </Card>
            <Card>
              <SectionTitle icon={<IconBed size={20} stroke={1.75} />}>
                {vi.handover.byBed}
              </SectionTitle>
              <Table.ScrollContainer minWidth={640}>
                <Table striped stripedColor="var(--pc-surface)" className="pc-table">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>{vi.common.bed}</Table.Th>
                      <Table.Th>{vi.handover.events}</Table.Th>
                      <Table.Th>{vi.handover.resolved}</Table.Th>
                      <Table.Th>{vi.handover.unresolved}</Table.Th>
                      <Table.Th>{vi.handover.stateChanges}</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {data.beds.map((b) => {
                      const counts = Object.entries(b.event_counts) as [EventCode, number][];
                      return (
                        <Table.Tr key={b.bed_id}>
                          <Table.Td fw={700}>{b.code}</Table.Td>
                          <Table.Td>
                            {counts.length === 0
                              ? vi.handover.noEvents
                              : counts.map(([code, n]) => (
                                  <div key={code}>
                                    {vi.event[code]}: <b>{n}</b>
                                  </div>
                                ))}
                          </Table.Td>
                          <Table.Td className="pc-num">{b.alerts_resolved}</Table.Td>
                          <Table.Td className="pc-num">{b.alerts_unresolved}</Table.Td>
                          <Table.Td className="pc-num">{b.state_change_count}</Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </Card>
          </Stack>
        ) : null}
      </div>
    </Stack>
  );
}
