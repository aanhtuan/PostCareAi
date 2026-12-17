// Trang của vai trò người nhà trước khi có F36 (F35 R2). Không mở WebSocket, không gọi API nhân viên.
// Thiết kế cho điện thoại: một cột, chữ lớn (F39).
import { Avatar, Button, Center, Group, Paper, Stack, Text } from '@mantine/core';
import { IconHeartbeat, IconLock, IconLogout } from '@tabler/icons-react';

import { useAuth } from '../../auth/useAuth';
import { EmptyState } from '../../components/EmptyState';
import { vi } from '../../i18n/vi';

export function FamilyPlaceholder() {
  const { user, logout } = useAuth();
  return (
    <Center mih="100vh" p="md" bg="var(--pc-surface)">
      <Paper withBorder radius="xl" shadow="xs" p={{ base: 'lg', sm: 'xl' }} w={440} maw="100%">
        <Stack gap="lg">
          <Group gap="sm" wrap="nowrap">
            <span
              className="pc-tile"
              data-tone="brand"
              style={{ width: 40, height: 40 }}
              aria-hidden
            >
              <IconHeartbeat size={24} stroke={1.75} />
            </span>
            <Text fw={700} size="xl">
              {vi.app.name}
            </Text>
          </Group>
          {user && (
            <Group gap="sm" wrap="nowrap">
              <Avatar radius="xl" color="brand">
                {(user.full_name.trim().split(/\s+/).at(-1)?.[0] ?? '').toLocaleUpperCase('vi')}
              </Avatar>
              <Text size="lg" lh={1.3}>
                <Text span fw={600} size="lg" display="block">
                  {user.full_name}
                </Text>
                <Text span c="dimmed" size="sm" display="block">
                  {vi.role[user.role]}
                </Text>
              </Text>
            </Group>
          )}
          <EmptyState icon={IconLock} message={vi.family.noAccess} hint={vi.family.noAccessHint} />
          <Button
            variant="default"
            size="md"
            leftSection={<IconLogout size={18} stroke={1.75} />}
            onClick={logout}
          >
            {vi.auth.logout}
          </Button>
        </Stack>
      </Paper>
    </Center>
  );
}
