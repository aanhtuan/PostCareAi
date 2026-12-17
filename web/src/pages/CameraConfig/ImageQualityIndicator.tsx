// Chỉ báo chất lượng hình ảnh (F08 R10; PDF §9.1): độ sáng trung bình 0–255 và FPS từ heartbeat
// của worker (khối `runtime`, F06). Chỉ hiển thị số liệu, không kết luận tốt/kém (nguồn không có ngưỡng).
import { Card, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconBrightnessUp, IconChartBar, IconGauge, IconPhotoOff } from '@tabler/icons-react';

import { EmptyState } from '../../components/EmptyState';
import { SectionTitle } from '../../components/PageHeader';

import type { CameraRuntimeOut } from '../../api/types';
import { fmt, vi } from '../../i18n/vi';
import { formatTime } from '../../utils/time';

const t = vi.cameraConfig.imageQuality;
const number = (v: number, digits: number) =>
  v.toLocaleString('vi-VN', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export function ImageQualityIndicator({
  runtime,
}: {
  runtime: CameraRuntimeOut | null | undefined;
}) {
  return (
    <Card h="100%">
      <SectionTitle icon={<IconChartBar size={20} stroke={1.75} />}>{t.title}</SectionTitle>
      {runtime ? (
        <Stack gap="sm">
          <SimpleGrid cols={2} spacing="sm">
            <Group gap="sm" wrap="nowrap">
              <span
                className="pc-tile"
                data-tone="brand"
                style={{ width: 40, height: 40 }}
                aria-hidden
              >
                <IconBrightnessUp size={22} stroke={1.75} />
              </span>
              <Stack gap={0}>
                <Text size="sm" c="dimmed">
                  {t.brightness}
                </Text>
                <Text size="xl" fw={700} className="pc-num" data-testid="quality-brightness">
                  {runtime.brightness == null ? vi.common.none : number(runtime.brightness, 0)}
                </Text>
              </Stack>
            </Group>
            <Group gap="sm" wrap="nowrap">
              <span
                className="pc-tile"
                data-tone="brand"
                style={{ width: 40, height: 40 }}
                aria-hidden
              >
                <IconGauge size={22} stroke={1.75} />
              </span>
              <Stack gap={0}>
                <Text size="sm" c="dimmed">
                  {t.fps}
                </Text>
                <Text size="xl" fw={700} className="pc-num" data-testid="quality-fps">
                  {runtime.fps == null ? vi.common.none : number(runtime.fps, 1)}
                </Text>
              </Stack>
            </Group>
          </SimpleGrid>
          <Text size="xs" c="dimmed">
            {fmt(t.updatedAt, { time: formatTime(runtime.updated_at) })}
          </Text>
        </Stack>
      ) : (
        <EmptyState compact icon={IconPhotoOff} message={t.noData} />
      )}
    </Card>
  );
}
