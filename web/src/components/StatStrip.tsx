import { Group, Stack, Text } from '@mantine/core';
import type { Icon } from '@tabler/icons-react';

import type { Tone } from './tone';

export type StatItem = { label: string; value: number; icon: Icon; tone: Tone };

/** Dải số liệu: một khối chia ô, mỗi ô có tile icon pastel (F39). */
export function StatStrip({ items }: { items: StatItem[] }) {
  return (
    <div className="pc-stat-strip" role="list">
      {items.map(({ label, value, icon: Ico, tone }) => (
        <Group key={label} gap="md" wrap="nowrap" role="listitem" aria-label={`${label}: ${value}`}>
          <span className="pc-tile" data-tone={tone} style={{ width: 44, height: 44 }} aria-hidden>
            <Ico size={22} stroke={1.75} />
          </span>
          <Stack gap={0} style={{ minWidth: 0 }}>
            <Text fw={700} fz={28} lh={1.15} className="pc-num" aria-hidden>
              {value}
            </Text>
            <Text size="sm" c="dimmed" lineClamp={2} aria-hidden>
              {label}
            </Text>
          </Stack>
        </Group>
      ))}
    </div>
  );
}
