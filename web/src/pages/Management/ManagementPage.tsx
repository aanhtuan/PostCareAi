// Màn hình "Quản lý giường" (PDF §9.1; F03): giường, bệnh nhân, camera.
// ADMIN thêm/sửa/xóa (mềm)/khôi phục; vai trò khác chỉ xem danh mục (QA#15, QA#36).
// Mở/kết thúc phiên (F04) vẫn dành cho vai trò được ghi. Khu vực, ca trực: F37.
import { Alert, Button, Group, SimpleGrid, Stack, Switch, Table, Text } from '@mantine/core';
import {
  IconAdjustments,
  IconArrowsExchange,
  IconBed,
  IconDeviceCctv,
  IconInfoCircle,
  IconPlayerPlay,
  IconPlayerPause,
  IconUser,
} from '@tabler/icons-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { useBeds, useCameras, usePatients } from '../../api/hooks';
import { CATALOG_ADMIN_ROLES, type BedOut, type CameraOut, type PatientOut } from '../../api/types';
import { useAuth } from '../../auth/useAuth';
import { ToneBadge } from '../../components/Badges';
import { PageHeader } from '../../components/PageHeader';
import { CAMERA_ICON, CAMERA_TONE } from '../../components/tone';
import { fmt, vi } from '../../i18n/vi';
import { formatTime } from '../../utils/time';
import { AreasTab } from './AreasTab';
import { BedForm } from './BedForm';
import { CameraForm } from './CameraForm';
import { useRestore } from './catalogActions';
import {
  ConfirmDeleteDialog,
  RowActions,
  Section,
  UsageBadge,
  type DeleteTarget,
} from './CatalogParts';
import { EndSessionButton } from './EndSessionButton';
import { PatientForm } from './PatientForm';
import { PauseCaptureButton } from './PauseCaptureButton';
import { ShiftsTab } from './ShiftsTab';
import { StartSessionDialog } from './StartSessionDialog';
import { TransferSessionDialog } from './TransferSessionDialog';

/** Bệnh nhân của phiên đang mở, kèm "Chuyển từ giường …" và nhãn tạm dừng thu hình. */
function SessionCell({ bed }: { bed: BedOut }) {
  const s = bed.active_session;
  if (!s) return <>{vi.common.none}</>;
  return (
    <Stack gap={2}>
      <Text size="sm">{s.patient_code}</Text>
      {s.previous_bed_code && (
        <Text size="xs" c="dimmed">
          {fmt(vi.session.transferredFrom, { bed: s.previous_bed_code })}
        </Text>
      )}
      {s.paused_at && (
        <ToneBadge tone="orange" icon={IconPlayerPause} title={vi.capture.paused}>
          {vi.capture.pausedShort}
        </ToneBadge>
      )}
    </Stack>
  );
}

type FormState =
  | { kind: 'bed'; item: BedOut | null }
  | { kind: 'patient'; item: PatientOut | null }
  | { kind: 'camera'; item: CameraOut | null }
  | null;

export function ManagementPage() {
  const { user, canWrite } = useAuth();
  const isAdmin = user !== null && CATALOG_ADMIN_ROLES.includes(user.role);
  const [showDeleted, setShowDeleted] = useState(false);
  const beds = useBeds(showDeleted);
  const patients = usePatients(showDeleted);
  const cameras = useCameras(showDeleted);
  const restore = useRestore();
  const [startFor, setStartFor] = useState<BedOut | null>(null);
  const [transferFor, setTransferFor] = useState<BedOut | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [toDelete, setToDelete] = useState<DeleteTarget | null>(null);

  return (
    <Stack gap="lg">
      <PageHeader
        title={vi.management.title}
        actions={
          <Switch
            label={vi.catalog.showDeleted}
            checked={showDeleted}
            onChange={(e) => setShowDeleted(e.currentTarget.checked)}
          />
        }
      />
      {!isAdmin && (
        <Alert variant="light" color="gray" icon={<IconInfoCircle size={20} stroke={1.75} />}>
          {vi.catalog.readOnly}
        </Alert>
      )}

      <Section
        title={vi.management.beds}
        icon={<IconBed size={20} stroke={1.75} />}
        canAdd={isAdmin}
        onAdd={() => setForm({ kind: 'bed', item: null })}
      >
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{vi.bed.code}</Table.Th>
              <Table.Th>{vi.bed.area}</Table.Th>
              <Table.Th>{vi.management.cameras}</Table.Th>
              <Table.Th>{vi.management.currentPatient}</Table.Th>
              <Table.Th>{vi.management.startedAt}</Table.Th>
              <Table.Th>{vi.catalog.usage}</Table.Th>
              {(canWrite || isAdmin) && <Table.Th>{vi.management.actions}</Table.Th>}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {(beds.data ?? []).map((b) => (
              <Table.Tr key={b.id}>
                <Table.Td fw={700}>{b.code}</Table.Td>
                <Table.Td>{b.area.name}</Table.Td>
                <Table.Td>
                  {b.camera ? (
                    <Stack gap={2}>
                      <Text size="sm">{b.camera.name}</Text>
                      <Group
                        gap={4}
                        wrap="nowrap"
                        data-tone={CAMERA_TONE[b.camera.status]}
                        style={{ color: 'var(--tone-ink)' }}
                      >
                        {(() => {
                          const Ico = CAMERA_ICON[b.camera.status];
                          return <Ico size={14} stroke={1.75} aria-hidden />;
                        })()}
                        <Text size="xs" c="inherit">
                          {vi.cameraStatus[b.camera.status]}
                        </Text>
                      </Group>
                    </Stack>
                  ) : (
                    <Text size="sm" c="dimmed">
                      {vi.camera.notAssigned}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>
                  <SessionCell bed={b} />
                </Table.Td>
                <Table.Td className="pc-num">
                  {b.active_session ? formatTime(b.active_session.started_at) : vi.common.none}
                </Table.Td>
                <Table.Td>
                  <UsageBadge active={b.is_active} />
                </Table.Td>
                {(canWrite || isAdmin) && (
                  <Table.Td className="pc-wrap" miw={300}>
                    <Group gap="xs">
                      {canWrite &&
                        b.is_active &&
                        (b.active_session ? (
                          <>
                            <EndSessionButton session={b.active_session} />
                            <Button
                              size="xs"
                              variant="default"
                              leftSection={<IconArrowsExchange size={16} stroke={1.75} />}
                              onClick={() => setTransferFor(b)}
                            >
                              {vi.session.transfer}
                            </Button>
                            <PauseCaptureButton session={b.active_session} />
                          </>
                        ) : (
                          <Button
                            size="xs"
                            leftSection={<IconPlayerPlay size={16} stroke={1.75} />}
                            onClick={() => setStartFor(b)}
                          >
                            {vi.session.start}
                          </Button>
                        ))}
                      {isAdmin && (
                        <RowActions
                          active={b.is_active}
                          onEdit={() => setForm({ kind: 'bed', item: b })}
                          onDelete={() =>
                            setToDelete({
                              resource: 'beds',
                              id: b.id,
                              name: fmt(vi.bed.title, { code: b.code }),
                            })
                          }
                          onRestore={() =>
                            restore('beds', b.id, fmt(vi.bed.title, { code: b.code }))
                          }
                        />
                      )}
                    </Group>
                  </Table.Td>
                )}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Section>

      <Section
        title={vi.management.cameras}
        icon={<IconDeviceCctv size={20} stroke={1.75} />}
        canAdd={isAdmin}
        onAdd={() => setForm({ kind: 'camera', item: null })}
      >
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{vi.camera.name}</Table.Th>
              <Table.Th>{vi.camera.sourceType}</Table.Th>
              <Table.Th>{vi.camera.source}</Table.Th>
              <Table.Th>{vi.common.bed}</Table.Th>
              <Table.Th>{vi.camera.observationProfileColumn}</Table.Th>
              <Table.Th>{vi.camera.status}</Table.Th>
              {isAdmin && <Table.Th>{vi.management.actions}</Table.Th>}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {(cameras.data ?? []).map((c) => (
              <Table.Tr key={c.id}>
                <Table.Td fw={600}>{c.name}</Table.Td>
                <Table.Td>{vi.sourceType[c.source_type]}</Table.Td>
                <Table.Td>
                  <Text
                    size="xs"
                    c="dimmed"
                    className="pc-wrap"
                    style={{ wordBreak: 'break-all' }}
                    maw={280}
                  >
                    {c.source}
                  </Text>
                </Table.Td>
                <Table.Td>{c.bed_code ?? vi.common.none}</Table.Td>
                <Table.Td>{vi.observationProfile[c.observation_profile]}</Table.Td>
                <Table.Td>
                  {c.is_active ? (
                    <ToneBadge tone={CAMERA_TONE[c.status]} icon={CAMERA_ICON[c.status]}>
                      {vi.cameraStatus[c.status]}
                    </ToneBadge>
                  ) : (
                    <UsageBadge active={false} />
                  )}
                </Table.Td>
                {isAdmin && (
                  <Table.Td>
                    <Group gap="xs" wrap="nowrap">
                      {c.is_active && (
                        <Button
                          size="xs"
                          variant="light"
                          component={Link}
                          to={`/cameras/${c.id}/config`}
                          leftSection={<IconAdjustments size={16} stroke={1.75} />}
                        >
                          {vi.cameraConfig.open}
                        </Button>
                      )}
                      <RowActions
                        active={c.is_active}
                        onEdit={() => setForm({ kind: 'camera', item: c })}
                        onDelete={() =>
                          setToDelete({ resource: 'cameras', id: c.id, name: c.name })
                        }
                        onRestore={() => restore('cameras', c.id, c.name)}
                      />
                    </Group>
                  </Table.Td>
                )}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Section>

      <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="lg">
        <Section
          title={vi.management.patients}
          icon={<IconUser size={20} stroke={1.75} />}
          canAdd={isAdmin}
          onAdd={() => setForm({ kind: 'patient', item: null })}
        >
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{vi.management.patientCode}</Table.Th>
                <Table.Th>{vi.management.patientNote}</Table.Th>
                <Table.Th>{vi.camera.status}</Table.Th>
                {isAdmin && <Table.Th>{vi.management.actions}</Table.Th>}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {(patients.data ?? []).map((p) => (
                <Table.Tr key={p.id}>
                  <Table.Td fw={600}>{p.code}</Table.Td>
                  <Table.Td>{p.note ?? vi.common.none}</Table.Td>
                  <Table.Td>
                    {p.is_active ? (
                      <ToneBadge tone={p.active_session_id ? 'brand' : 'gray'}>
                        {p.active_session_id ? vi.management.inSession : vi.management.free}
                      </ToneBadge>
                    ) : (
                      <UsageBadge active={false} />
                    )}
                  </Table.Td>
                  {isAdmin && (
                    <Table.Td>
                      <RowActions
                        active={p.is_active}
                        onEdit={() => setForm({ kind: 'patient', item: p })}
                        onDelete={() =>
                          setToDelete({
                            resource: 'patients',
                            id: p.id,
                            name: fmt(vi.bedCard.patient, { code: p.code }),
                          })
                        }
                        onRestore={() =>
                          restore('patients', p.id, fmt(vi.bedCard.patient, { code: p.code }))
                        }
                      />
                    </Table.Td>
                  )}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Section>

        <AreasTab isAdmin={isAdmin} showDeleted={showDeleted} />
        <ShiftsTab isAdmin={isAdmin} showDeleted={showDeleted} />
      </SimpleGrid>

      {form?.kind === 'bed' && (
        <BedForm key={form.item?.id ?? 'new'} bed={form.item} onClose={() => setForm(null)} />
      )}
      {form?.kind === 'patient' && (
        <PatientForm
          key={form.item?.id ?? 'new'}
          patient={form.item}
          onClose={() => setForm(null)}
        />
      )}
      {form?.kind === 'camera' && (
        <CameraForm key={form.item?.id ?? 'new'} camera={form.item} onClose={() => setForm(null)} />
      )}
      <ConfirmDeleteDialog target={toDelete} onClose={() => setToDelete(null)} />
      <StartSessionDialog bed={startFor} onClose={() => setStartFor(null)} />
      <TransferSessionDialog
        bed={transferFor}
        beds={beds.data ?? []}
        onClose={() => setTransferFor(null)}
      />
    </Stack>
  );
}
