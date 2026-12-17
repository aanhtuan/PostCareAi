// Khung chờ (skeleton) khi tải trang (F39 R9): giữ đúng bố cục sắp hiện để trang không nhảy, có dải
// sáng lướt qua (tắt khi người dùng chọn giảm chuyển động). Có nhãn ẩn "Đang tải…" cho trình đọc màn hình.
import { SimpleGrid, Stack } from '@mantine/core';
import type { CSSProperties, ReactNode } from 'react';

import { vi } from '../i18n/vi';

function Bone({
  w = '100%',
  h = 12,
  r,
  style,
}: {
  w?: number | string;
  h?: number;
  r?: number;
  style?: CSSProperties;
}) {
  return (
    <span
      className="pc-skel"
      aria-hidden
      style={{ width: w, height: h, borderRadius: r, ...style }}
    />
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" className="pc-fade-in">
      <span className="pc-sr-only">{vi.common.loading}</span>
      {children}
    </div>
  );
}

function HeaderBones() {
  return (
    <Stack gap={8}>
      <Bone w={260} h={26} />
      <Bone w={180} h={12} />
    </Stack>
  );
}

function StatBones({ n = 4 }: { n?: number }) {
  return (
    <div className="pc-stat-strip" style={{ '--pc-stat-cols': n } as CSSProperties} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Bone w={44} h={44} r={10} />
          <Stack gap={8} style={{ flex: 1 }}>
            <Bone w={56} h={22} />
            <Bone w="70%" h={10} />
          </Stack>
        </div>
      ))}
    </div>
  );
}

function CardBones({ lines = 3 }: { lines?: number }) {
  return (
    <div className="pc-skel-card">
      <Stack gap={14}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <Bone w="45%" h={18} />
          <Bone w={84} h={20} r={999} />
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Bone w={48} h={48} r={12} />
          <Stack gap={8} style={{ flex: 1 }}>
            {Array.from({ length: lines - 1 }, (_, i) => (
              <Bone key={i} w={i === 0 ? '80%' : '55%'} h={11} />
            ))}
          </Stack>
        </div>
        <Bone w="60%" h={11} />
      </Stack>
    </div>
  );
}

/** Tổng quan: tiêu đề, dải số liệu, ba thẻ giường, hai khối danh sách. */
export function OverviewSkeleton() {
  return (
    <Frame>
      <Stack gap="lg">
        <HeaderBones />
        <StatBones />
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          <CardBones />
          <CardBones />
          <CardBones />
        </SimpleGrid>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <CardBones lines={4} />
          <CardBones lines={4} />
        </SimpleGrid>
      </Stack>
    </Frame>
  );
}

/** Danh sách thẻ (cảnh báo, dòng thời gian, bàn giao). */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Frame>
      <Stack gap="sm">
        {Array.from({ length: rows }, (_, i) => (
          <CardBones key={i} />
        ))}
      </Stack>
    </Frame>
  );
}

/** Theo dõi trực tiếp: khung hình lớn + cột thông tin. */
export function LiveSkeleton() {
  return (
    <Frame>
      <Stack gap="lg">
        <HeaderBones />
        <div
          style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}
        >
          <Bone h={0} r={16} style={{ aspectRatio: '16 / 9', height: 'auto' }} />
          <Stack gap="md">
            <CardBones lines={4} />
            <CardBones lines={3} />
          </Stack>
        </div>
      </Stack>
    </Frame>
  );
}

/** Giám sát camera: dải số liệu + lưới khung hình. */
export function CameraWallSkeleton() {
  return (
    <Frame>
      <Stack gap="lg">
        <HeaderBones />
        <StatBones n={3} />
        <div className="pc-cam-grid">
          {Array.from({ length: 4 }, (_, i) => (
            <Bone key={i} h={0} r={16} style={{ aspectRatio: '16 / 9', height: 'auto' }} />
          ))}
        </div>
      </Stack>
    </Frame>
  );
}
