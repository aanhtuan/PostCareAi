import { Image, Loader, Stack, Text } from '@mantine/core';
import { useEffect, useState } from 'react';

import { apiBlob } from '../api/client';
import { fmt, vi } from '../i18n/vi';
import { formatDateTime } from '../utils/time';

// `key` gắn kết quả với đúng ảnh đã yêu cầu; khác key hiện tại nghĩa là đang tải.
type Result = { key: string; url: string | null };

/** Khung hiển thị lúc tạo cảnh báo (F41 R7): tải bằng fetch có token, hiện qua object URL. */
export function AlertSnapshot({
  alertId,
  expiresAt,
}: {
  alertId: number;
  expiresAt: string | null | undefined;
}) {
  const key = `${alertId}:${expiresAt ?? ''}`;
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!expiresAt) return;
    let url: string | null = null;
    let cancelled = false;
    apiBlob(`/alerts/${alertId}/snapshot`)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setResult({ key, url });
      })
      .catch(() => {
        if (!cancelled) setResult({ key, url: null });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [alertId, expiresAt, key]);

  const current = result?.key === key ? result : null;
  if (!expiresAt) {
    return (
      <Text c="dimmed" size="sm">
        {vi.alerts.snapshotNone}
      </Text>
    );
  }
  return (
    <Stack gap={4}>
      <Text size="sm" fw={500}>
        {vi.alerts.snapshotTitle}
      </Text>
      {current === null && <Loader size="sm" />}
      {current?.url === null && (
        <Text c="dimmed" size="sm">
          {vi.alerts.snapshotLoadError}
        </Text>
      )}
      {current?.url && (
        <Image src={current.url} alt={vi.alerts.snapshotTitle} radius="sm" maw={640} />
      )}
      <Text c="dimmed" size="xs">
        {fmt(vi.alerts.snapshotExpires, { time: formatDateTime(expiresAt) })}
      </Text>
    </Stack>
  );
}
