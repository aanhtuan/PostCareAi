// Màn hình "Cấu hình camera" (F08 R8–R10; PDF §9.1). Chỉ ADMIN (route bọc RequireRole; API kiểm tra
// lại). Lưu ROI hoặc ngưỡng → API tăng config_version → worker tải lại ≤5 s (F06; A02).
import { Alert, Button, Card, Grid, Stack } from '@mantine/core';
import { IconArrowLeft, IconInfoCircle, IconPolygon } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Link, useParams, useSearchParams } from 'react-router';

import { ApiError } from '../../api/client';
import {
  useCameraDetail,
  useCameraThresholds,
  useSaveRoi,
  useSaveThresholds,
} from '../../api/hooks';
import { useAuth } from '../../auth/useAuth';
import { ErrorState, LoadingState } from '../../components/EmptyState';
import { LiveSkeleton } from '../../components/Skeletons';
import { PageHeader, SectionTitle } from '../../components/PageHeader';
import { fmt, vi } from '../../i18n/vi';
import { apiErrorMessage } from '../Management/errorMessage';
import { ImageQualityIndicator } from './ImageQualityIndicator';
import { RoiEditor } from './RoiEditor';
import { ThresholdsForm } from './ThresholdsForm';

/** Làm mới số liệu chất lượng hình ảnh mỗi 2 giây (giả định R10). */
const RUNTIME_POLL_MS = 2000;

const t = vi.cameraConfig;

/** Lỗi lưu → câu tiếng Việt; ROI sai dùng câu theo `details.reason` (cùng mã với web). */
function errorMessage(err: unknown): string {
  if (err instanceof ApiError && err.code === 'INVALID_ROI_POLYGON') {
    const reason = String(err.details.reason ?? '');
    if (reason in t.roi.reasons) return t.roi.reasons[reason as keyof typeof t.roi.reasons];
  }
  return apiErrorMessage(err) ?? vi.common.genericError;
}

export function CameraConfigPage() {
  const cameraId = Number(useParams().cameraId);
  const [params] = useSearchParams();
  const { token } = useAuth();
  const camera = useCameraDetail(cameraId, RUNTIME_POLL_MS);
  const thresholds = useCameraThresholds(cameraId);
  const saveRoi = useSaveRoi(cameraId);
  const saveThresholds = useSaveThresholds(cameraId);

  if (camera.isPending) return <LiveSkeleton />;
  if (!camera.data) return <ErrorState message={vi.common.loadError} />;
  const cam = camera.data;
  const requiresRoi = cam.observation_profile === 'BED_MONITORING';
  const online = cam.status === 'ONLINE';
  const livePath = params.get('from') === 'live' && cam.bed_id ? `/beds/${cam.bed_id}/live` : null;
  const title = livePath ? (cam.roi_polygon ? vi.live.editRoi : vi.live.drawRoi) : t.title;

  const onError = (err: unknown) =>
    notifications.show({ color: 'red', message: errorMessage(err) });

  return (
    <Stack gap="lg">
      <PageHeader
        title={title}
        description={fmt(t.subtitle, {
          name: cam.name,
          bed: cam.bed_code ? fmt(vi.bed.title, { code: cam.bed_code }) : t.noBed,
        })}
        actions={
          <Button
            component={Link}
            to={livePath ?? '/management'}
            variant="default"
            leftSection={<IconArrowLeft size={18} stroke={1.75} />}
          >
            {livePath ? t.backToLive : t.back}
          </Button>
        }
      />
      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Card>
            <SectionTitle icon={<IconPolygon size={20} stroke={1.75} />}>
              {requiresRoi ? t.roi.title : vi.observationProfile[cam.observation_profile]}
            </SectionTitle>
            {requiresRoi ? (
              <>
                {online && cam.display_mode === 'SKELETON' && (
                  <Alert
                    mb="sm"
                    color="brand"
                    variant="light"
                    icon={<IconInfoCircle size={20} stroke={1.75} />}
                  >
                    {t.roi.useBlurredImage}
                  </Alert>
                )}
                <RoiEditor
                  cameraId={cam.id}
                  token={token}
                  online={online}
                  initial={cam.roi_polygon}
                  saving={saveRoi.isPending}
                  onSave={(points) =>
                    saveRoi.mutate(points, {
                      onSuccess: () => notifications.show({ color: 'green', message: t.roi.saved }),
                      onError,
                    })
                  }
                />
              </>
            ) : (
              <Alert
                color="brand"
                variant="light"
                icon={<IconInfoCircle size={20} stroke={1.75} />}
              >
                {vi.camera.observationProfileNoRoi}
              </Alert>
            )}
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }}>
          <ImageQualityIndicator runtime={cam.runtime} />
        </Grid.Col>
      </Grid>
      <Card>
        {thresholds.data ? (
          <ThresholdsForm
            data={thresholds.data}
            saving={saveThresholds.isPending}
            onSave={(overrides) =>
              saveThresholds.mutate(overrides, {
                onSuccess: () =>
                  notifications.show({ color: 'green', message: t.thresholds.saved }),
                onError,
              })
            }
            onReset={() =>
              saveThresholds.mutate(
                {},
                {
                  onSuccess: () =>
                    notifications.show({ color: 'green', message: t.thresholds.resetDone }),
                  onError,
                },
              )
            }
          />
        ) : thresholds.isError ? (
          <ErrorState message={errorMessage(thresholds.error)} />
        ) : (
          <LoadingState />
        )}
      </Card>
    </Stack>
  );
}
