import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { OverviewOut, UserOut } from '../../api/types';
import { vi as viText } from '../../i18n/vi';
import { mockFetch, renderWithProviders } from '../../test/render';
import { CameraWallPage, MAX_STREAMS } from './CameraWallPage';

const nurse: UserOut = {
  id: 1,
  username: 'nurse',
  full_name: 'Nguyễn Thị Hoa',
  role: 'NURSE',
  is_active: true,
  created_at: '2026-11-17T00:00:00Z',
};
const T = '2026-10-12T07:38:34Z';

type Bed = OverviewOut['beds'][number];

function bed(id: number, code: string, extra: Partial<Bed> = {}): Bed {
  return {
    bed_id: id,
    code,
    area: 'Khu hậu phẫu',
    session: { id, patient_code: `BN-00${id}`, started_at: T, paused_at: null },
    camera: { id, name: `Camera ${code}`, status: 'ONLINE' },
    pending_alert_count: 0,
    acknowledged_alert_count: 0,
    max_open_priority: null,
    state: {
      bed_id: id,
      body_state: 'LYING',
      observation_quality: 'GOOD',
      activity_level: 'LOW',
      rest_status: 'UNKNOWN',
      face_status: 'NOT_VISIBLE',
      face_signals: {
        eyes_closed: false,
        eyes_closed_prolonged: false,
        brow_down: false,
        eye_squint: false,
        nose_sneer: false,
        mouth_change: false,
      },
      updated_at: T,
    },
    ...extra,
  };
}

function setup(beds: Bed[]) {
  mockFetch({ '/api/v1/overview': { current_shift: null, beds } });
  return renderWithProviders(<CameraWallPage />, nurse, '/monitor');
}

const tiles = () => screen.getAllByRole('button', { name: new RegExp(viText.bedCard.openLive) });

describe('CameraWallPage', () => {
  it('shows a loading skeleton, then one tile per bed that has a camera', async () => {
    setup([
      bed(1, 'A01'),
      bed(2, 'A02', { camera: { id: 2, name: 'Camera A02', status: 'OFFLINE' } }),
      bed(3, 'A03', { camera: null }),
    ]);
    expect(screen.getByRole('status')).toHaveTextContent(viText.common.loading);
    expect(await screen.findByText(viText.cameraWall.title)).toBeInTheDocument();
    expect(tiles()).toHaveLength(2);
    expect(screen.queryByText('Giường A03')).not.toBeInTheDocument();
    // Camera đang kết nối: có luồng hình; mất kết nối: khung báo, không có ảnh đứng yên.
    expect(screen.getByRole('img', { name: 'Giường A01' })).toHaveAttribute(
      'src',
      expect.stringContaining('/api/v1/cameras/1/stream.mjpeg'),
    );
    expect(screen.getAllByTestId('camera-wall-offline')).toHaveLength(1);
    expect(
      screen.getByRole('listitem', { name: `${viText.cameraWall.statStreaming}: 1` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('listitem', { name: `${viText.cameraWall.statOffline}: 1` }),
    ).toBeInTheDocument();
  });

  it('puts beds with high-priority pending alerts first and marks them', async () => {
    setup([bed(1, 'A01'), bed(2, 'A02', { pending_alert_count: 3, max_open_priority: 'HIGH' })]);
    await screen.findByText(viText.cameraWall.title);
    const [first, second] = tiles();
    expect(first).toHaveAccessibleName(expect.stringContaining('Giường A02'));
    expect(first).toHaveAttribute('data-alert', 'high');
    expect(within(first).getByText('3 cảnh báo chờ')).toBeInTheDocument();
    expect(second).not.toHaveAttribute('data-alert');
  });

  it('shows paused capture instead of a stream', async () => {
    setup([
      bed(1, 'A01', { session: { id: 1, patient_code: 'BN-001', started_at: T, paused_at: T } }),
    ]);
    await screen.findByText(viText.cameraWall.title);
    expect(screen.queryByRole('img', { name: 'Giường A01' })).not.toBeInTheDocument();
    expect(screen.getAllByText(viText.capture.pausedShort).length).toBeGreaterThan(0);
  });

  it('filters by connection status', async () => {
    setup([
      bed(1, 'A01'),
      bed(2, 'A02', { camera: { id: 2, name: 'Camera A02', status: 'OFFLINE' } }),
    ]);
    await screen.findByText(viText.cameraWall.title);
    await userEvent.click(screen.getByText(viText.cameraWall.filterOffline));
    expect(tiles()).toHaveLength(1);
    expect(tiles()[0]).toHaveAccessibleName(expect.stringContaining('Giường A02'));
  });

  it(`opens at most ${MAX_STREAMS} streams per page`, async () => {
    setup(Array.from({ length: 6 }, (_, i) => bed(i + 1, `A0${i + 1}`)));
    await screen.findByText(viText.cameraWall.title);
    expect(tiles()).toHaveLength(MAX_STREAMS);
    expect(
      screen.getByText(viText.cameraWall.pageHint.replace('{n}', String(MAX_STREAMS))),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '2' }));
    expect(tiles()).toHaveLength(2);
  });

  it('explains how to add cameras when none are assigned', async () => {
    setup([bed(1, 'A01', { camera: null })]);
    expect(await screen.findByText(viText.cameraWall.empty)).toBeInTheDocument();
    expect(screen.getByText(viText.cameraWall.emptyHint)).toBeInTheDocument();
  });
});
