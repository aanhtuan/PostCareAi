// "Giám sát camera" (F39 R8, yêu cầu người dùng): lưới hình ảnh trực tiếp của mọi camera đang gắn
// với giường, kèm trạng thái quan sát và số cảnh báo chờ. Chỉ đọc dữ liệu có sẵn từ `/overview` và
// stream MJPEG (F07); không thêm API. Mỗi trang tối đa MAX_STREAMS luồng vì trình duyệt chỉ mở ~6
// kết nối HTTP/1.1 tới một máy chủ: quá số này các yêu cầu API khác sẽ bị chặn (giả định hằng số UI).
import { Group, Pagination, SegmentedControl, Stack, Text } from '@mantine/core';
import {
  IconBellRinging,
  IconFilter,
  IconPlayerPause,
  IconPlugConnected,
  IconVideo,
  IconVideoOff,
} from '@tabler/icons-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { useOverview } from '../../api/hooks';
import type { OverviewBedOut } from '../../api/types';
import { useAuth } from '../../auth/useAuth';
import { CameraStream } from '../../components/CameraStream';
import { EmptyState, ErrorState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { CameraWallSkeleton } from '../../components/Skeletons';
import { StatStrip } from '../../components/StatStrip';
import { BODY_STATE_ICON } from '../../components/tone';
import { fmt, vi } from '../../i18n/vi';
import { bedCardStatus, bedCardTone, sortBedsByAttention } from '../Overview/bedCardStatus';

export const MAX_STREAMS = 4;

type Filter = 'ALL' | 'ONLINE' | 'OFFLINE';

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

function CameraTile({ bed, token }: { bed: OverviewBedOut; token: string | null }) {
  const navigate = useNavigate();
  const camera = bed.camera!;
  const online = camera.status === 'ONLINE';
  const paused = bed.session?.paused_at != null;
  const status = statusOf(bed);
  const high = status === 'NEW_ALERT' && bed.max_open_priority === 'HIGH';
  const alertTone = bedCardTone(status, bed.max_open_priority);
  const bodyState = bed.state?.body_state ?? 'NO_OBSERVATION';
  const BodyIcon = BODY_STATE_ICON[bodyState];
  const bedName = fmt(vi.bed.title, { code: bed.code });
  const open = () => navigate(`/beds/${bed.bed_id}/live`);

  let stateChip: { icon: typeof BodyIcon; label: string };
  if (!bed.session) stateChip = { icon: IconVideo, label: vi.live.noSession };
  else if (paused) stateChip = { icon: IconPlayerPause, label: vi.capture.pausedShort };
  else stateChip = { icon: BodyIcon, label: vi.bodyState[bodyState] };
  const StateIcon = stateChip.icon;

  return (
    <button
      type="button"
      className="pc-cam-tile"
      data-alert={high ? 'high' : undefined}
      onClick={open}
      aria-label={fmt(vi.cameraWall.tileLabel, { bed: bedName, camera: camera.name })}
    >
      <div className="pc-cam-media">
        {online && !paused ? (
          <CameraStream
            cameraId={camera.id}
            token={token}
            online
            roi={null}
            alt={fmt(vi.live.streamAlt, { code: bed.code })}
          />
        ) : (
          <div className="pc-cam-offline" data-testid="camera-wall-offline">
            {paused ? (
              <IconPlayerPause size={34} stroke={1.5} aria-hidden />
            ) : (
              <IconVideoOff size={34} stroke={1.5} aria-hidden />
            )}
            <Text fw={600} c="inherit">
              {paused ? vi.capture.pausedShort : vi.cameraStatus.OFFLINE}
            </Text>
          </div>
        )}
      </div>

      <div className="pc-cam-top">
        <span className="pc-glass-chip" style={{ overflow: 'hidden' }}>
          <Text span fw={700} fz={14} c="inherit">
            {bedName}
          </Text>
          <Text span fz={13} c="inherit" className="pc-cam-sub" truncate>
            {camera.name}
          </Text>
        </span>
        {online ? (
          <span className="pc-glass-chip">
            <span className="pc-live-dot" aria-hidden />
            {vi.cameraWall.live}
          </span>
        ) : (
          <span className="pc-glass-chip" data-tone="gray">
            <IconVideoOff size={14} stroke={2} aria-hidden />
            {vi.cameraStatus.OFFLINE}
          </span>
        )}
      </div>

      <div className="pc-cam-bottom">
        <span className="pc-glass-chip" style={{ overflow: 'hidden' }}>
          <StateIcon size={15} stroke={2} aria-hidden />
          <Text span fz={13} c="inherit" truncate>
            {stateChip.label}
          </Text>
        </span>
        {bed.pending_alert_count > 0 && (
          <span className="pc-glass-chip pc-num" data-tone={alertTone}>
            <IconBellRinging size={14} stroke={2} aria-hidden />
            {fmt(vi.cameraWall.pendingChip, { n: bed.pending_alert_count })}
          </span>
        )}
      </div>
    </button>
  );
}

export function CameraWallPage() {
  const { token } = useAuth();
  const overview = useOverview();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [page, setPage] = useState(1);

  if (overview.isPending) return <CameraWallSkeleton />;
  if (overview.isError && !overview.data) return <ErrorState message={vi.common.loadError} />;

  const withCamera = (overview.data?.beds ?? []).filter((b) => b.camera !== null);
  const sorted = sortBedsByAttention(withCamera, (b) => ({
    status: statusOf(b),
    maxPriority: b.max_open_priority,
  }));
  const onlineCount = withCamera.filter((b) => b.camera?.status === 'ONLINE').length;
  const offlineCount = withCamera.filter((b) => b.camera?.status === 'OFFLINE').length;
  const alertBeds = withCamera.filter((b) => b.pending_alert_count > 0).length;

  const shown = sorted.filter((b) =>
    filter === 'ALL'
      ? true
      : filter === 'ONLINE'
        ? b.camera?.status === 'ONLINE'
        : b.camera?.status !== 'ONLINE',
  );
  const pages = Math.max(1, Math.ceil(shown.length / MAX_STREAMS));
  const current = Math.min(page, pages);
  const pageItems = shown.slice((current - 1) * MAX_STREAMS, current * MAX_STREAMS);

  return (
    <Stack gap="lg">
      <PageHeader
        title={vi.cameraWall.title}
        description={vi.cameraWall.description}
        actions={
          withCamera.length > 0 && (
            <Group gap="xs" wrap="nowrap">
              <IconFilter size={16} stroke={1.75} color="var(--pc-muted)" aria-hidden />
              <SegmentedControl
                aria-label={vi.cameraWall.filterLabel}
                value={filter}
                onChange={(v) => {
                  setFilter(v as Filter);
                  setPage(1);
                }}
                data={[
                  { value: 'ALL', label: vi.cameraWall.filterAll },
                  { value: 'ONLINE', label: vi.cameraWall.filterOnline },
                  { value: 'OFFLINE', label: vi.cameraWall.filterOffline },
                ]}
              />
            </Group>
          )
        }
      />

      {withCamera.length > 0 && (
        <StatStrip
          items={[
            {
              label: vi.cameraWall.statStreaming,
              value: onlineCount,
              icon: IconPlugConnected,
              tone: 'green',
            },
            {
              label: vi.cameraWall.statOffline,
              value: offlineCount,
              icon: IconVideoOff,
              tone: 'gray',
            },
            {
              label: vi.cameraWall.statAlerts,
              value: alertBeds,
              icon: IconBellRinging,
              tone: alertBeds > 0 ? 'red' : 'gray',
            },
          ]}
        />
      )}

      {withCamera.length === 0 ? (
        <EmptyState
          icon={IconVideo}
          tone="brand"
          message={vi.cameraWall.empty}
          hint={vi.cameraWall.emptyHint}
        />
      ) : shown.length === 0 ? (
        <EmptyState icon={IconFilter} message={vi.cameraWall.emptyFilter} />
      ) : (
        <div className="pc-cam-grid pc-stagger" key={`${filter}-${current}`}>
          {pageItems.map((b) => (
            <CameraTile key={b.bed_id} bed={b} token={token} />
          ))}
        </div>
      )}

      {shown.length > MAX_STREAMS && (
        <Group justify="space-between" wrap="wrap">
          <Text size="sm" c="dimmed">
            {fmt(vi.cameraWall.pageHint, { n: MAX_STREAMS })}
          </Text>
          <Pagination total={pages} value={current} onChange={setPage} />
        </Group>
      )}
    </Stack>
  );
}
