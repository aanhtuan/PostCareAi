import { Loader, Stack, Text } from '@mantine/core';
import { IconAlertCircle, IconInbox, type Icon } from '@tabler/icons-react';
import type { ReactNode } from 'react';

import type { Tone } from './tone';

type Props = {
  /** Câu chính (đã lấy từ vi.ts). */
  message: ReactNode;
  /** Câu hướng dẫn phụ (tuỳ chọn). */
  hint?: ReactNode;
  icon?: Icon;
  tone?: Tone;
  action?: ReactNode;
  /** Bản gọn trong thẻ nhỏ. */
  compact?: boolean;
};

/** Trạng thái rỗng / lỗi: icon trong tile tròn pastel + một câu hướng dẫn (F39). */
export function EmptyState({
  message,
  hint,
  icon: IconCmp = IconInbox,
  tone = 'gray',
  action,
  compact = false,
}: Props) {
  const size = compact ? 40 : 56;
  return (
    <Stack align="center" gap={compact ? 6 : 10} py={compact ? 'md' : 'xl'} ta="center">
      <span
        className="pc-tile"
        data-tone={tone}
        style={{ width: size, height: size, borderRadius: '50%' }}
        aria-hidden
      >
        <IconCmp size={compact ? 20 : 26} stroke={1.75} />
      </span>
      <Text fw={500} size={compact ? 'sm' : 'md'}>
        {message}
      </Text>
      {hint && (
        <Text size="sm" c="dimmed" maw={420}>
          {hint}
        </Text>
      )}
      {action}
    </Stack>
  );
}

export function ErrorState({ message, hint }: { message: ReactNode; hint?: ReactNode }) {
  return <EmptyState message={message} hint={hint} icon={IconAlertCircle} tone="red" />;
}

/** Đang tải: vòng quay màu chính, căn giữa. */
export function LoadingState({ label }: { label?: ReactNode }) {
  return (
    <Stack align="center" gap="xs" py="xl">
      <Loader size="md" type="oval" />
      {label && (
        <Text size="sm" c="dimmed">
          {label}
        </Text>
      )}
    </Stack>
  );
}
