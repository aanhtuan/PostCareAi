import { Group, Stack, Text } from '@mantine/core';
import type { Icon } from '@tabler/icons-react';

import type { Tone } from './tone';

export type StatItem = { label: string; value: number; icon: Icon; tone: Tone };

/** Dải số liệu: một khối chia ô, mỗi ô có tile icon pastel (F39). */
export function StatStrip({ items }: { items: StatItem[] }) {
  return (
    <div
      className="pc-stat-strip"
      role="list"
      style={{ '--pc-stat-cols': items.length } as React.CSSProperties}
    >
      {items.map(({ label, value, icon: Ico, tone }) => (
        <Group key={label} gap="sm" wrap="nowrap" role="listitem" aria-label={`${label}: ${value}`}>
          <span className="pc-tile pc-stat-tile" data-tone={tone} aria-hidden>
            <Ico size={22} stroke={1.75} />
          </span>
          <Stack gap={0} style={{ minWidth: 0 }}>
            <Text fw={700} fz={28} lh={1.15} className="pc-num" aria-hidden>
              {value}
            </Text>
            <Text size="sm" c="dimmed" lh={1.35} aria-hidden>
              {label}
            </Text>
          </Stack>
        </Group>
      ))}
    </div>
  );
}
