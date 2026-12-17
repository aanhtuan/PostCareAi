import { Badge, Card, Group, MultiSelect, Select, Stack, Text, TextInput } from '@mantine/core';
import { IconBellOff, IconCalendarTime, IconFilter, IconVolume } from '@tabler/icons-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { useAlerts, useBeds, type AlertFilter } from '../../api/hooks';
import {
  ALERT_STATUSES,
  PRIORITIES,
  type AlertOut,
  type AlertStatus,
  type Priority,
} from '../../api/types';
import { AlertCard } from '../../components/AlertCard';
import { AlertDetailModal } from '../../components/AlertDetailModal';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { ListSkeleton } from '../../components/Skeletons';
import { ALERT_STATUS_TONE } from '../../components/tone';
import { fmt, vi } from '../../i18n/vi';
import { bedOptionLabel } from '../../utils/bedLabel';
import { fromLocalInput } from '../../utils/time';
import { groupAlerts } from './sortAlerts';

/** Danh sách nhóm theo trạng thái. Gắn lại khi bộ lọc đổi nên chỉ cảnh báo đến sau mới nhấn mạnh. */
function AlertList({ items, onDetail }: { items: AlertOut[]; onDetail: (id: number) => void }) {
  const [initialIds] = useState(() => new Set(items.map((a) => a.id)));
  return (
    <Stack gap="lg">
      {groupAlerts(items).map((g) => (
        <Stack key={g.status} gap="sm" className="pc-stagger">
          <Group gap="xs" data-tone={ALERT_STATUS_TONE[g.status]}>
            <span
              style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--tone)' }}
              aria-hidden
            />
            <Text fw={600} size="sm">
              {vi.alertStatus[g.status]}
            </Text>
            <Badge variant="default" size="sm" radius="xl" className="pc-num">
              {g.items.length}
            </Badge>
          </Group>
          {g.items.map((a) => (
            <AlertCard
              key={a.id}
              alert={a}
              isNew={a.status === 'PENDING' && !initialIds.has(a.id)}
              onDetail={() => onDetail(a.id)}
            />
          ))}
        </Stack>
      ))}
    </Stack>
  );
}

export function AlertsPage() {
  // Gồm cả giường đã xóa để xem lại lịch sử (F03 R17).
  const beds = useBeds(true);
  const [status, setStatus] = useState<AlertStatus[]>([]);
  const [priority, setPriority] = useState<Priority[]>([]);
  const [bedId, setBedId] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [detailId, setDetailId] = useState<number | null>(null);
  const [params, setParams] = useSearchParams();
  const requestedId = Number(params.get('alert'));
  const linkedAlert =
    Number.isSafeInteger(requestedId) && requestedId > 0 ? requestedId : undefined;

  const filter: AlertFilter = {
    status: status.length ? status : undefined,
    priority: priority.length ? priority : undefined,
    bed_id: bedId ? Number(bedId) : undefined,
    from: from ? fromLocalInput(from) : undefined,
    to: to ? fromLocalInput(to) : undefined,
    limit: 100,
  };
  const alerts = useAlerts(filter);
  const items = alerts.data?.items ?? [];
  const detail = items.find((a) => a.id === detailId) ?? null;

  return (
    <Stack gap="lg">
      <PageHeader
        title={vi.alerts.title}
        description={
          <Group gap={6} wrap="nowrap" component="span">
            <IconVolume size={16} stroke={1.75} aria-hidden />
            <span>{vi.alerts.soundHint}</span>
          </Group>
        }
        actions={
          alerts.data ? (
            <Text size="sm" c="dimmed" className="pc-num">
              {fmt(vi.common.total, { n: alerts.data.total })}
            </Text>
          ) : null
        }
      />
      <Card padding="md" className="no-print">
        <Group align="end" gap="md">
          <MultiSelect
            label={vi.alerts.status}
            placeholder={vi.common.all}
            data={ALERT_STATUSES.map((s) => ({ value: s, label: vi.alertStatus[s] }))}
            value={status}
            onChange={(v) => setStatus(v as AlertStatus[])}
            leftSection={<IconFilter size={16} stroke={1.75} />}
            clearable
            w={{ base: '100%', sm: 220 }}
          />
          <MultiSelect
            label={vi.alerts.priority}
            placeholder={vi.common.all}
            data={PRIORITIES.filter((p) => p === 'MEDIUM' || p === 'HIGH').map((p) => ({
              value: p,
              label: vi.priority[p],
            }))}
            value={priority}
            onChange={(v) => setPriority(v as Priority[])}
            clearable
            w={{ base: '100%', sm: 200 }}
          />
          <Select
            label={vi.common.bed}
            placeholder={vi.common.all}
            data={(beds.data ?? []).map((b) => ({
              value: String(b.id),
              label: bedOptionLabel(b),
            }))}
            value={bedId}
            onChange={setBedId}
            clearable
            w={{ base: '100%', sm: 160 }}
          />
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
        </Group>
      </Card>
      {alerts.isPending ? (
        <ListSkeleton rows={3} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={IconBellOff}
            tone="green"
            message={vi.alerts.empty}
            hint={vi.alerts.emptyHint}
          />
        </Card>
      ) : (
        <AlertList items={items} onDetail={setDetailId} />
      )}
      <AlertDetailModal
        alert={detail}
        alertId={linkedAlert}
        onClose={() => {
          setDetailId(null);
          if (linkedAlert !== undefined) {
            const next = new URLSearchParams(params);
            next.delete('alert');
            setParams(next, { replace: true });
          }
        }}
      />
    </Stack>
  );
}
