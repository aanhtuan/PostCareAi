// Quản lý người dùng (F35), chỉ ADMIN. Route bọc RequireRole trong App.tsx.
import {
  Avatar,
  Button,
  Card,
  Group,
  Modal,
  Select,
  Stack,
  Switch,
  Table,
  Text,
} from '@mantine/core';
import {
  IconFilter,
  IconKey,
  IconLock,
  IconLockOpen,
  IconPencil,
  IconUserPlus,
  IconUsers,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';

import { USER_ROLES, type UserOut, type UserRole } from '../../../api/types';
import { useSetUserLocked, useUsers } from '../../../api/users';
import { useAuth } from '../../../auth/useAuth';
import { ToneBadge } from '../../../components/Badges';
import { EmptyState, ErrorState } from '../../../components/EmptyState';
import { PageHeader } from '../../../components/PageHeader';
import { vi } from '../../../i18n/vi';
import { showUserError } from './errors';
import { ResetPasswordDialog } from './ResetPasswordDialog';
import { UserForm } from './UserForm';

const ALL = '__all__';
const roleFilterOptions = [
  { value: ALL, label: vi.users.allRoles },
  ...USER_ROLES.map((r) => ({ value: r, label: vi.role[r] })),
];

export function UsersPage() {
  const { user: me } = useAuth();
  const [role, setRole] = useState<string>(ALL);
  const [showLocked, setShowLocked] = useState(false);
  const users = useUsers({
    role: role === ALL ? undefined : (role as UserRole),
    include_inactive: showLocked || undefined,
  });
  const setLocked = useSetUserLocked();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserOut | null>(null);
  const [lockFor, setLockFor] = useState<UserOut | null>(null);
  const [resetFor, setResetFor] = useState<UserOut | null>(null);

  const toggle = (u: UserOut, locked: boolean, after?: () => void) =>
    setLocked.mutate(
      { id: u.id, locked },
      {
        onSuccess: () => {
          notifications.show({
            color: 'teal',
            message: locked ? vi.users.locked : vi.users.unlocked,
          });
          after?.();
        },
        onError: showUserError,
      },
    );

  const items = users.data?.items ?? [];

  return (
    <Stack gap="lg">
      <PageHeader
        title={vi.users.title}
        actions={
          <Button
            leftSection={<IconUserPlus size={18} stroke={1.75} />}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            {vi.users.add}
          </Button>
        }
      />
      <Group gap="lg">
        <Select
          aria-label={vi.users.role}
          data={roleFilterOptions}
          value={role}
          onChange={(v) => setRole(v ?? ALL)}
          allowDeselect={false}
          leftSection={<IconFilter size={16} stroke={1.75} />}
          w={220}
        />
        <Switch
          label={vi.users.showLocked}
          checked={showLocked}
          onChange={(e) => setShowLocked(e.currentTarget.checked)}
        />
      </Group>
      <Card padding={0} className="pc-section">
        {users.isError && <ErrorState message={vi.common.loadError} />}
        <Table.ScrollContainer minWidth={720}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{vi.users.username}</Table.Th>
                <Table.Th>{vi.users.fullName}</Table.Th>
                <Table.Th>{vi.users.role}</Table.Th>
                <Table.Th>{vi.users.statusLabel}</Table.Th>
                <Table.Th>{vi.users.actions}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {items.length === 0 && !users.isLoading && (
                <Table.Tr>
                  <Table.Td colSpan={5}>
                    <EmptyState icon={IconUsers} message={vi.users.empty} />
                  </Table.Td>
                </Table.Tr>
              )}
              {items.map((u) => (
                <Table.Tr key={u.id}>
                  <Table.Td c="dimmed">{u.username}</Table.Td>
                  <Table.Td>
                    <Group gap="sm" wrap="nowrap">
                      <Avatar size={30} radius="xl" color="brand">
                        {(u.full_name.trim().split(/\s+/).at(-1)?.[0] ?? '').toLocaleUpperCase(
                          'vi',
                        )}
                      </Avatar>
                      <Text size="sm" fw={500}>
                        {u.full_name}
                      </Text>
                    </Group>
                  </Table.Td>
                  <Table.Td>{vi.role[u.role]}</Table.Td>
                  <Table.Td>
                    <ToneBadge
                      tone={u.is_active ? 'green' : 'gray'}
                      icon={u.is_active ? undefined : IconLock}
                    >
                      {u.is_active ? vi.users.status.active : vi.users.status.locked}
                    </ToneBadge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap="xs" wrap="nowrap">
                      <Button
                        size="xs"
                        variant="default"
                        leftSection={<IconPencil size={16} stroke={1.75} />}
                        onClick={() => {
                          setEditing(u);
                          setFormOpen(true);
                        }}
                      >
                        {vi.users.edit}
                      </Button>
                      <Button
                        size="xs"
                        variant="default"
                        leftSection={<IconKey size={16} stroke={1.75} />}
                        onClick={() => setResetFor(u)}
                      >
                        {vi.users.resetPassword}
                      </Button>
                      {u.is_active ? (
                        <Button
                          size="xs"
                          variant="default"
                          className="pc-danger-hover"
                          leftSection={<IconLock size={16} stroke={1.75} />}
                          disabled={u.id === me?.id}
                          onClick={() => setLockFor(u)}
                        >
                          {vi.users.lock}
                        </Button>
                      ) : (
                        <Button
                          size="xs"
                          variant="light"
                          leftSection={<IconLockOpen size={16} stroke={1.75} />}
                          onClick={() => toggle(u, false)}
                        >
                          {vi.users.unlock}
                        </Button>
                      )}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Card>

      <UserForm opened={formOpen} user={editing} onClose={() => setFormOpen(false)} />
      <ResetPasswordDialog user={resetFor} onClose={() => setResetFor(null)} />
      <Modal opened={lockFor !== null} onClose={() => setLockFor(null)} title={vi.users.lock}>
        <Stack>
          <Text>{vi.users.confirmLock}</Text>
          {lockFor && (
            <Text size="sm" c="dimmed">
              {lockFor.full_name} ({lockFor.username})
            </Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setLockFor(null)}>
              {vi.common.cancel}
            </Button>
            <Button
              color="red.9"
              leftSection={<IconLock size={16} stroke={1.75} />}
              loading={setLocked.isPending}
              onClick={() => lockFor && toggle(lockFor, true, () => setLockFor(null))}
            >
              {vi.common.confirm}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
