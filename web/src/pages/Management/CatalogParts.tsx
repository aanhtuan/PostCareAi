// Thành phần dùng chung cho các mục danh mục trên màn hình Quản lý (F03; F37 dùng lại):
// khung mục, nút Sửa/Xóa/Khôi phục, nhãn trạng thái, hộp thoại xác nhận xóa mềm (QA#36).
import {
  ActionIcon,
  Alert,
  Button,
  Card,
  Group,
  Modal,
  Stack,
  Table,
  Text,
  Tooltip,
} from '@mantine/core';
import { IconPencil, IconPlus, IconRestore, IconTrash } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import type { ReactNode } from 'react';

import { useCatalogLifecycle, type CatalogResource } from '../../api/hooks';
import { ToneBadge } from '../../components/Badges';
import { SectionTitle } from '../../components/PageHeader';
import { fmt, vi } from '../../i18n/vi';
import { apiErrorMessage } from './errorMessage';

export type DeleteTarget = { resource: CatalogResource; id: number; name: string };

export function ConfirmDeleteDialog({
  target,
  onClose,
}: {
  target: DeleteTarget | null;
  onClose: () => void;
}) {
  const lifecycle = useCatalogLifecycle();
  const close = () => {
    lifecycle.reset();
    onClose();
  };
  const message = apiErrorMessage(lifecycle.error);
  return (
    <Modal
      opened={target !== null}
      onClose={close}
      title={target ? fmt(vi.catalog.deleteTitle, { name: target.name }) : ''}
    >
      <Stack>
        <Text>{vi.catalog.confirmDelete}</Text>
        {message && (
          <Alert color="red" variant="light">
            {message}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={close}>
            {vi.common.cancel}
          </Button>
          <Button
            color="red.9"
            leftSection={<IconTrash size={16} stroke={1.75} />}
            loading={lifecycle.isPending}
            onClick={() =>
              target &&
              lifecycle.mutate(
                { resource: target.resource, id: target.id, action: 'delete' },
                {
                  onSuccess: () => {
                    notifications.show({
                      color: 'teal',
                      message: fmt(vi.catalog.deletedDone, { name: target.name }),
                    });
                    close();
                  },
                },
              )
            }
          >
            {vi.catalog.delete}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function UsageBadge({ active }: { active: boolean }) {
  return active ? (
    <ToneBadge tone="green">{vi.catalog.inUse}</ToneBadge>
  ) : (
    <ToneBadge tone="gray" icon={IconTrash}>
      {vi.catalog.deleted}
    </ToneBadge>
  );
}

type RowActionsProps = {
  active: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: () => void;
};

export function RowActions({ active, onEdit, onDelete, onRestore }: RowActionsProps) {
  if (!active) {
    return (
      <Button
        size="xs"
        variant="light"
        leftSection={<IconRestore size={16} stroke={1.75} />}
        onClick={onRestore}
      >
        {vi.catalog.restore}
      </Button>
    );
  }
  return (
    <Group gap={4} wrap="nowrap">
      <Tooltip label={vi.catalog.edit}>
        <ActionIcon aria-label={vi.catalog.edit} onClick={onEdit}>
          <IconPencil size={18} stroke={1.75} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label={vi.catalog.delete}>
        <ActionIcon aria-label={vi.catalog.delete} className="pc-danger-hover" onClick={onDelete}>
          <IconTrash size={18} stroke={1.75} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

export function Section({
  title,
  icon,
  canAdd,
  onAdd,
  children,
}: {
  title: string;
  icon?: ReactNode;
  canAdd: boolean;
  onAdd: () => void;
  children: ReactNode;
}) {
  return (
    <Card component="section" aria-label={title} className="pc-section">
      <SectionTitle
        icon={icon}
        right={
          canAdd && (
            <Button
              size="xs"
              variant="light"
              leftSection={<IconPlus size={16} stroke={1.75} />}
              onClick={onAdd}
            >
              {vi.catalog.add}
            </Button>
          )
        }
      >
        {title}
      </SectionTitle>
      <Table.ScrollContainer minWidth={480}>{children}</Table.ScrollContainer>
    </Card>
  );
}
