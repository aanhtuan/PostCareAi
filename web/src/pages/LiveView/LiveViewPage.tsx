// "Theo dõi trực tiếp" (F07; PDF §9.1): ảnh camera qua MJPEG (đã render theo chế độ hiển thị
// trong worker, F28), Bed ROI vẽ đè, chế độ hiển thị, trạng thái camera và phiên. Trạng thái cập nhật realtime qua WebSocket (F21 AC5: `bed.state`,
// `event.created`, `camera.status`); polling 2 s chỉ là đường dự phòng khi mất WebSocket.
import { Alert, Button, Card, Divider, Grid, Group, Select, Stack, Text } from '@mantine/core';
import {
  IconBed,
  IconClockHour4,
  IconPlugConnected,
  IconPolygon,
  IconUser,
  IconVideo,
  IconVideoOff,
} from '@tabler/icons-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { useCameraDetail, useOverview } from '../../api/hooks';
import type { CameraStatus } from '../../api/types';
import { useAuth } from '../../auth/useAuth';
import { ToneBadge } from '../../components/Badges';
import { CameraStream } from '../../components/CameraStream';
import { EmptyState } from '../../components/EmptyState';
import { LiveSkeleton } from '../../components/Skeletons';
import { PageHeader } from '../../components/PageHeader';
import { BODY_STATE_ICON, CAMERA_ICON, CAMERA_TONE, type Tone } from '../../components/tone';
import { fmt, vi } from '../../i18n/vi';
import { formatTime } from '../../utils/time';
import { CameraForm } from '../Management/CameraForm';
import { DisplayModeControl } from './DisplayModeControl';
import { LiveJournal } from './LiveJournal';
import { ObservationDetails } from './ObservationDetails';

const POLL_MS = 2000; // giả định F07 R5; chỉ khi WebSocket không mở (F21)

export function LiveViewPage() {
  const { bedId } = useParams();
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [editBed, setEditBed] = useState<number | null>(null);
  const [connection, setConnection] = useState<{
    bedId: number;
    cameraId: number;
    version: number;
  } | null>(null);
  const overview = useOverview();
  const beds = overview.data?.beds ?? [];
  const selectedId = bedId ? Number(bedId) : beds[0]?.bed_id;
  const bed = beds.find((b) => b.bed_id === selectedId);
  const connecting = connection?.bedId === selectedId ? connection : null;
  const cameraDetail = useCameraDetail(
    connecting?.cameraId ?? bed?.camera?.id,
    POLL_MS,
    connecting !== null,
  );
  const detail = cameraDetail.data;
  const ready =
    connecting &&
    bed?.camera?.id === connecting.cameraId &&
    detail?.status === 'ONLINE' &&
    detail.has_current_frames &&
    detail.config_version >= connecting.version;
  if (ready) setConnection(null);
  const waiting = connecting && !ready;

  if (overview.isPending) return <LiveSkeleton />;
  // Ưu tiên trạng thái từ chi tiết camera (mới hơn), rồi tới tổng quan.
  const cameraStatus: CameraStatus | null = bed?.camera
    ? (cameraDetail.data?.status ?? bed.camera.status)
    : null;
  const roi = cameraDetail.data?.roi_polygon ?? null;
  const requiresRoi = detail?.observation_profile === 'BED_MONITORING';
  const showSkeleton = detail?.display_mode === 'SKELETON';
  const paused = !!bed?.session?.paused_at;
  const canObserve = cameraStatus === 'ONLINE' && !waiting && !paused && (!requiresRoi || !!roi);
  const state = canObserve ? (bed?.state ?? null) : null;
  const observationReason = paused
    ? vi.capture.pausedShort
    : canObserve
      ? state
        ? vi.quality[state.observation_quality]
        : vi.live.noState
      : undefined;
  const bodyState = state?.body_state ?? 'NO_OBSERVATION';
  const camTone: Tone = waiting ? 'orange' : cameraStatus ? CAMERA_TONE[cameraStatus] : 'gray';
  const CamIcon = cameraStatus ? CAMERA_ICON[cameraStatus] : IconVideoOff;
  const BodyIcon = BODY_STATE_ICON[bodyState];
  const bodyTone: Tone = bodyState === 'NO_OBSERVATION' ? (state ? 'orange' : 'gray') : 'brand';
  const statusText = waiting
    ? vi.live.waitingForCamera
    : cameraStatus
      ? vi.cameraStatus[cameraStatus]
      : vi.camera.notAssigned;

  return (
    <Stack gap="lg">
      <PageHeader
        title={vi.live.title}
        actions={
          <Select
            label={vi.live.chooseBed}
            data={beds.map((b) => ({
              value: String(b.bed_id),
              label: fmt(vi.bed.title, { code: b.code }),
            }))}
            value={selectedId ? String(selectedId) : null}
            onChange={(v) => v && navigate(`/beds/${v}/live`)}
            allowDeselect={false}
            leftSection={<IconBed size={16} stroke={1.75} />}
            w={220}
          />
        }
      />
      {bed && (
        <Grid
          type="container"
          breakpoints={{ xs: '540px', sm: '720px', md: '900px', lg: '1100px', xl: '1280px' }}
          gutter="lg"
          align="flex-start"
          columns={15}
        >
          <Grid.Col span={{ base: 15, sm: 8 }}>
            <Card>
              <Stack gap="sm">
                {bed.camera && cameraStatus ? (
                  <>
                    <Group gap={8} c="dimmed">
                      <IconVideo size={18} stroke={1.75} aria-hidden />
                      <Text size="sm" fw={500} c="var(--pc-ink)">
                        {showSkeleton ? vi.live.skeletonTitle : vi.live.displayTitle}
                      </Text>
                    </Group>
                    <CameraStream
                      key={`${bed.camera.id}:${showSkeleton ? 'skeleton' : 'display'}`}
                      cameraId={bed.camera.id}
                      token={token}
                      online={!waiting && cameraStatus === 'ONLINE'}
                      offlineText={statusText}
                      roi={showSkeleton ? null : roi}
                      view={showSkeleton ? 'skeleton' : 'display'}
                      alt={
                        showSkeleton
                          ? vi.live.skeletonTitle
                          : fmt(vi.live.streamAlt, { code: bed.code })
                      }
                    />
                    {detail && (
                      <DisplayModeControl cameraId={bed.camera.id} mode={detail.display_mode} />
                    )}
                  </>
                ) : (
                  <EmptyState icon={IconVideoOff} message={statusText} />
                )}
              </Stack>
            </Card>
          </Grid.Col>
          <Grid.Col span={{ base: 15, sm: 7 }}>
            <Card>
              <Stack gap="sm">
                <Group justify="space-between" wrap="nowrap" align="flex-start">
                  <Text fw={700} size="xl">
                    {fmt(vi.bed.title, { code: bed.code })}
                  </Text>
                  <ToneBadge tone={camTone} icon={CamIcon} size="lg" role="status">
                    {statusText}
                  </ToneBadge>
                </Group>
                {detail && (
                  <Text size="sm" c="dimmed">
                    {fmt(vi.live.observationProfile, {
                      profile: vi.observationProfile[detail.observation_profile],
                    })}
                  </Text>
                )}
                {isAdmin && (
                  <Group gap="xs">
                    <Button
                      size="sm"
                      variant="light"
                      leftSection={<IconPlugConnected size={16} stroke={1.75} />}
                      disabled={!!bed.session || (!!bed.camera && detail?.id !== bed.camera.id)}
                      onClick={() => setEditBed(bed.bed_id)}
                    >
                      {vi.live.connectCamera}
                    </Button>
                    {bed.camera && requiresRoi && roi && (
                      <Button
                        component={Link}
                        to={`/cameras/${bed.camera.id}/config?from=live`}
                        size="sm"
                        variant="default"
                        leftSection={<IconPolygon size={16} stroke={1.75} />}
                      >
                        {vi.live.editRoi}
                      </Button>
                    )}
                  </Group>
                )}
                {isAdmin && editBed === bed.bed_id && !bed.session && (
                  <CameraForm
                    camera={bed.camera && detail?.id === bed.camera.id ? detail : null}
                    onClose={() => setEditBed(null)}
                    connect={{
                      bedId: bed.bed_id,
                      bedCode: bed.code,
                      onSaved: (saved) =>
                        setConnection({
                          bedId: bed.bed_id,
                          cameraId: saved.id,
                          version: saved.config_version,
                        }),
                    }}
                  />
                )}
                {waiting && (
                  <Text size="sm" c="dimmed" role="status">
                    {!detail?.worker_active
                      ? fmt(vi.live.startWorkerHint, { id: String(connecting.cameraId) })
                      : vi.live.checkCameraSource}
                  </Text>
                )}
                {isAdmin && bed.session && cameraStatus !== 'ONLINE' && (
                  <Text size="sm" c="dimmed">
                    {vi.live.connectActiveSession}
                  </Text>
                )}
                {bed.session ? (
                  <Group gap={6} wrap="nowrap" align="flex-start">
                    <IconUser size={16} stroke={1.75} color="var(--pc-muted)" aria-hidden />
                    <Text size="sm">
                      <Text span fw={600}>
                        {vi.live.monitoring}
                      </Text>
                      {' · '}
                      {fmt(vi.live.sessionDetail, {
                        patient: bed.session.patient_code,
                        time: formatTime(bed.session.started_at),
                      })}
                    </Text>
                  </Group>
                ) : (
                  <Text size="sm" c="dimmed">
                    {vi.live.noSession}
                  </Text>
                )}
                <Group
                  gap="md"
                  wrap="nowrap"
                  p="md"
                  bg="var(--pc-surface)"
                  style={{ borderRadius: 10, border: '1px solid var(--pc-border)' }}
                >
                  <span
                    className="pc-tile"
                    data-tone={bodyTone}
                    style={{ width: 52, height: 52, borderRadius: 12 }}
                    aria-hidden
                  >
                    <BodyIcon size={28} stroke={1.75} />
                  </span>
                  <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                    <Text fw={600} size="lg" role="status">
                      {vi.bodyState[bodyState]}
                    </Text>
                    {observationReason && (
                      <Text size="sm" c="dimmed" role="status">
                        {observationReason}
                      </Text>
                    )}
                    {state && (
                      <Group gap={4} c="dimmed">
                        <IconClockHour4 size={14} stroke={1.75} aria-hidden />
                        <Text size="xs" c="dimmed" className="pc-num">
                          {fmt(vi.live.updatedAt, { time: formatTime(state.updated_at) })}
                        </Text>
                      </Group>
                    )}
                  </Stack>
                </Group>
                {bed.camera && cameraDetail.isSuccess && requiresRoi && !roi && (
                  <Alert
                    color="orange"
                    variant="light"
                    icon={<IconPolygon size={20} stroke={1.75} />}
                  >
                    <Group justify="space-between" gap="xs">
                      <div>
                        <Text fw={600} size="sm">
                          {vi.live.roiNotConfigured}
                        </Text>
                        <Text size="sm">
                          {isAdmin ? vi.live.drawRoiHint : vi.live.askAdminForRoi}
                        </Text>
                      </div>
                      {isAdmin && (
                        <Button
                          component={Link}
                          to={`/cameras/${bed.camera.id}/config?from=live`}
                          leftSection={<IconPolygon size={16} stroke={1.75} />}
                        >
                          {vi.live.drawRoi}
                        </Button>
                      )}
                    </Group>
                  </Alert>
                )}
                <Divider color="var(--pc-border)" />
                <ObservationDetails cameraName={bed.camera?.name} state={state} />
                <Divider color="var(--pc-border)" />
                <LiveJournal key={bed.bed_id} bedId={bed.bed_id} sessionId={bed.session?.id} />
              </Stack>
            </Card>
          </Grid.Col>
        </Grid>
      )}
    </Stack>
  );
}
