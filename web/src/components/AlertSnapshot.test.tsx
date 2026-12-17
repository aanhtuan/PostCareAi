import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi as vitest } from 'vitest';

import { tokenStore } from '../api/client';
import { vi } from '../i18n/vi';
import { server } from '../test/msw';
import { AlertSnapshot } from './AlertSnapshot';

function wrap(ui: ReactElement) {
  return <MantineProvider>{ui}</MantineProvider>;
}

const EXPIRES = '2026-12-17T10:00:00Z';

beforeEach(() => {
  URL.createObjectURL = vitest.fn(() => 'blob:snapshot');
  URL.revokeObjectURL = vitest.fn();
});

afterEach(() => {
  tokenStore.clear();
});

describe('AlertSnapshot', () => {
  it('loads the snapshot with the bearer token and shows it', async () => {
    tokenStore.set('abc');
    let auth: string | null = null;
    server.use(
      http.get('*/api/v1/alerts/7/snapshot', ({ request }) => {
        auth = request.headers.get('authorization');
        return new HttpResponse(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
          headers: { 'Content-Type': 'image/jpeg' },
        });
      }),
    );
    render(wrap(<AlertSnapshot alertId={7} expiresAt={EXPIRES} />));
    const img = await screen.findByRole('img', { name: vi.alerts.snapshotTitle });
    expect(img).toHaveAttribute('src', 'blob:snapshot');
    expect(auth).toBe('Bearer abc');
  });

  it('says there is no snapshot and does not fetch when none is attached', () => {
    render(wrap(<AlertSnapshot alertId={7} expiresAt={null} />));
    expect(screen.getByText(vi.alerts.snapshotNone)).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('shows an error line when the snapshot has expired on the server', async () => {
    server.use(
      http.get('*/api/v1/alerts/7/snapshot', () =>
        HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 }),
      ),
    );
    render(wrap(<AlertSnapshot alertId={7} expiresAt={EXPIRES} />));
    expect(await screen.findByText(vi.alerts.snapshotLoadError)).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });
});
