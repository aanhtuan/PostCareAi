import { Group, Stack, Table, Text } from '@mantine/core';
import { IconActivity, IconEye, IconMoodSearch, IconZzz } from '@tabler/icons-react';

import { SectionTitle } from '../../components/PageHeader';

import type { BedStateOut } from '../../api/types';
import { vi } from '../../i18n/vi';
import { FaceSignalsPanel } from './FaceSignalsPanel';

export function ObservationDetails({
  cameraName,
  state,
}: {
  cameraName?: string;
  state: BedStateOut | null;
}) {
  const face =
    state?.face_status === 'OK' ? (
      <FaceSignalsPanel state={state} />
    ) : state ? (
      vi.faceStatus[state.face_status]
    ) : (
      vi.common.none
    );
  const rows = [
    [vi.live.activity, state ? vi.activity[state.activity_level] : vi.common.none, IconActivity],
    [vi.live.rest, state ? vi.rest[state.rest_status] : vi.common.none, IconZzz],
    [vi.live.faceSignals, face, IconMoodSearch],
  ] as const;

  return (
    <Stack gap={0}>
      <SectionTitle
        icon={<IconEye size={20} stroke={1.75} />}
        right={
          <Text size="sm" c="dimmed">
            {cameraName ?? vi.camera.notAssigned}
          </Text>
        }
      >
        {vi.live.observationTitle}
      </SectionTitle>
      <Table verticalSpacing="xs" horizontalSpacing="xs" fz="md" highlightOnHover={false}>
        <Table.Tbody>
          {rows.map(([label, value, Ico]) => (
            <Table.Tr key={label}>
              <Table.Th scope="row" w="42%" fw={500} c="dimmed">
                <Group gap={8} wrap="nowrap">
                  <Ico size={16} stroke={1.75} aria-hidden />
                  {label}
                </Group>
              </Table.Th>
              <Table.Td>{value}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}
