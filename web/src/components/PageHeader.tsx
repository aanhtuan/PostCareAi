import { Group, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';

/** Tiêu đề trang thống nhất: tiêu đề + mô tả ngắn bên trái, thao tác bên phải. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Group justify="space-between" align="flex-end" gap="md" wrap="wrap">
      <Stack gap={4}>
        <Title order={2}>{title}</Title>
        {description && (
          <Text size="sm" c="dimmed">
            {description}
          </Text>
        )}
      </Stack>
      {actions && (
        <Group gap="sm" wrap="wrap">
          {actions}
        </Group>
      )}
    </Group>
  );
}

/** Tiêu đề khối trong thẻ: icon nhỏ + chữ, thao tác phụ bên phải. */
export function SectionTitle({
  icon,
  children,
  right,
}: {
  icon?: ReactNode;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <Group justify="space-between" gap="sm" mb="md" wrap="nowrap">
      <Group gap={8} wrap="nowrap">
        {icon && (
          <span style={{ color: 'var(--pc-muted)', display: 'inline-flex' }} aria-hidden>
            {icon}
          </span>
        )}
        <Title order={4}>{children}</Title>
      </Group>
      {right}
    </Group>
  );
}
