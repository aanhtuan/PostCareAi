import {
  ActionIcon,
  AppShell,
  Avatar,
  Box,
  Burger,
  Group,
  NavLink,
  ScrollArea,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import { useDisclosure, useLocalStorage } from '@mantine/hooks';
import {
  IconArrowsExchange,
  IconBellRinging,
  IconBuildingHospital,
  IconClockHour4,
  IconHeartbeat,
  IconLayoutDashboard,
  IconLayoutGrid,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconLogout,
  IconMapPin,
  IconTimelineEvent,
  IconUsers,
  IconVideo,
  type Icon,
} from '@tabler/icons-react';
import { useContext, useMemo } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { useAreas, useShifts } from '../api/hooks';
import type { UserRole } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { fmt, vi } from '../i18n/vi';
import { RealtimeContext } from '../realtime/RealtimeProvider';
import { currentShiftAndDate } from '../utils/shift';
import { shortClock } from '../utils/time';

type NavItem = { to: string; label: string; icon: Icon; roles?: readonly UserRole[] };

const NAV: NavItem[] = [
  { to: '/', label: vi.nav.overview, icon: IconLayoutDashboard },
  { to: '/live', label: vi.nav.live, icon: IconVideo },
  { to: '/monitor', label: vi.nav.cameras, icon: IconLayoutGrid },
  { to: '/alerts', label: vi.nav.alerts, icon: IconBellRinging },
  { to: '/timeline', label: vi.nav.timeline, icon: IconTimelineEvent },
  { to: '/handover', label: vi.nav.handover, icon: IconArrowsExchange },
  { to: '/management', label: vi.nav.management, icon: IconBuildingHospital },
  { to: '/management/users', label: vi.users.title, icon: IconUsers, roles: ['ADMIN'] }, // F35
];

const NAV_WIDTH = 240;
const NAV_WIDTH_COLLAPSED = 72;

function matches(pathname: string, to: string): boolean {
  if (to === '/') return pathname === '/';
  if (to === '/live') return pathname === '/live' || pathname.endsWith('/live');
  return pathname === to || pathname.startsWith(`${to}/`);
}

/** Chỉ mục khớp dài nhất được tô (ví dụ `/management/users` không tô cả `/management`). */
function isActive(pathname: string, to: string, items: NavItem[]): boolean {
  if (!matches(pathname, to)) return false;
  return !items.some((n) => n.to.length > to.length && matches(pathname, n.to));
}

function RealtimeStatus() {
  const status = useContext(RealtimeContext);
  // Lần kết nối đầu chưa phải "mất kết nối"; đóng lần nào sẽ chuyển sang `reconnecting`.
  const view =
    status === 'open'
      ? { tone: 'green', label: vi.realtime.connected }
      : status === 'connecting'
        ? { tone: 'gray', label: vi.realtime.connecting }
        : { tone: 'orange', label: vi.realtime.reconnecting };
  return (
    <Tooltip label={view.label}>
      <Group
        gap={8}
        wrap="nowrap"
        data-tone={view.tone}
        role="status"
        aria-label={view.label}
        px={10}
        py={4}
        style={{
          borderRadius: 999,
          background: 'var(--tone-tint)',
          color: 'var(--tone-ink)',
        }}
      >
        <Box
          w={8}
          h={8}
          style={{ borderRadius: '50%', background: 'var(--tone)', flex: 'none' }}
          aria-hidden
        />
        <Text size="xs" fw={500} visibleFrom="lg" lineClamp={1} maw={220}>
          {view.label}
        </Text>
      </Group>
    </Tooltip>
  );
}

/** Ca trực hiện tại và khu vực (một khu vực thì hiện tên). */
function ShiftChip() {
  const shifts = useShifts();
  const areas = useAreas();
  const current = useMemo(
    () => (shifts.data ? currentShiftAndDate(shifts.data, new Date()) : null),
    [shifts.data],
  );
  const activeAreas = areas.data?.filter((a) => a.is_active) ?? [];
  return (
    <Group gap="lg" wrap="nowrap" visibleFrom="md">
      {activeAreas.length === 1 && (
        <Group gap={6} wrap="nowrap" c="dimmed">
          <IconMapPin size={18} stroke={1.75} aria-hidden />
          <Text size="sm" c="var(--pc-ink)">
            {activeAreas[0].name}
          </Text>
        </Group>
      )}
      <Group gap={6} wrap="nowrap" c="dimmed">
        <IconClockHour4 size={18} stroke={1.75} aria-hidden />
        <Text size="sm" c="var(--pc-ink)" className="pc-num">
          {current
            ? fmt(vi.shift.label, {
                start: shortClock(current.shift.start_time),
                end: shortClock(current.shift.end_time),
              })
            : vi.shift.none}
        </Text>
      </Group>
    </Group>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts.at(-1)?.[0] ?? '').toLocaleUpperCase('vi');
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [opened, { toggle, close }] = useDisclosure();
  const [collapsed, setCollapsed] = useLocalStorage({
    key: 'postcare.navCollapsed',
    defaultValue: false,
  });
  const nav = NAV.filter((n) => !n.roles || (user !== null && n.roles.includes(user.role)));
  // Trên điện thoại menu là ngăn kéo đầy đủ nhãn; chỉ thu gọn ở màn hình rộng.
  const mini = collapsed && !opened;

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{
        width: mini ? NAV_WIDTH_COLLAPSED : NAV_WIDTH,
        breakpoint: 'sm',
        collapsed: { mobile: !opened },
      }}
      padding={{ base: 'md', sm: 'lg' }}
    >
      <AppShell.Header className="no-print">
        <Group h="100%" px={{ base: 'sm', sm: 'lg' }} justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger
              opened={opened}
              onClick={toggle}
              hiddenFrom="sm"
              size="sm"
              aria-label={vi.nav.openMenu}
            />
            <Group gap={10} wrap="nowrap">
              <span
                className="pc-tile"
                data-tone="brand"
                style={{ width: 32, height: 32 }}
                aria-hidden
              >
                <IconHeartbeat size={20} stroke={2} />
              </span>
              <Text fw={700} size="lg" style={{ whiteSpace: 'nowrap' }}>
                {vi.app.name}
              </Text>
            </Group>
          </Group>
          <Group gap="md" wrap="nowrap">
            <ShiftChip />
            <RealtimeStatus />
            {user && (
              <Group
                gap={10}
                wrap="nowrap"
                pl="md"
                style={{ borderLeft: '1px solid var(--pc-border)' }}
              >
                <Avatar color="brand" radius="xl" size={34}>
                  {initials(user.full_name)}
                </Avatar>
                <Text size="sm" lh={1.3} visibleFrom="sm">
                  <Text span fw={600} size="sm" display="block">
                    {user.full_name}
                  </Text>
                  <Text span c="dimmed" size="xs" display="block">
                    {vi.role[user.role]}
                  </Text>
                </Text>
                <Tooltip label={vi.auth.logout}>
                  <ActionIcon size="lg" aria-label={vi.auth.logout} onClick={logout}>
                    <IconLogout size={20} stroke={1.75} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            )}
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="sm" className="no-print pc-navbar">
        <AppShell.Section grow component={ScrollArea}>
          <Stack gap={4}>
            {nav.map((n) => {
              const active = isActive(pathname, n.to, nav);
              const Ico = n.icon;
              const link = (
                <NavLink
                  key={n.to}
                  component={Link}
                  to={n.to}
                  className="pc-nav-link"
                  label={mini ? undefined : n.label}
                  aria-label={mini ? n.label : undefined}
                  leftSection={<Ico size={20} stroke={1.75} />}
                  active={active}
                  onClick={close}
                  styles={
                    mini
                      ? { root: { justifyContent: 'center' }, section: { margin: 0 } }
                      : undefined
                  }
                />
              );
              return mini ? (
                <Tooltip key={n.to} label={n.label} position="right">
                  {link}
                </Tooltip>
              ) : (
                link
              );
            })}
          </Stack>
        </AppShell.Section>
        <AppShell.Section visibleFrom="sm">
          <UnstyledButton
            onClick={() => setCollapsed((c) => !c)}
            className="pc-nav-link"
            aria-label={collapsed ? vi.nav.expand : vi.nav.collapse}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              width: '100%',
              padding: '8px 12px',
              justifyContent: mini ? 'center' : 'flex-start',
            }}
          >
            {collapsed ? (
              <IconLayoutSidebarLeftExpand size={20} stroke={1.75} />
            ) : (
              <IconLayoutSidebarLeftCollapse size={20} stroke={1.75} />
            )}
            {!mini && <Text size="sm">{vi.nav.collapse}</Text>}
          </UnstyledButton>
        </AppShell.Section>
      </AppShell.Navbar>
      <AppShell.Main>
        {/* Chuyển trang: gắn lại khối theo đường dẫn (bỏ số id để đổi giường không chạy lại hiệu ứng). */}
        <Box maw={1440} mx="auto" className="pc-page" key={pathname.replace(/\/\d+/g, '/:id')}>
          <Outlet />
        </Box>
      </AppShell.Main>
    </AppShell>
  );
}
