// Theme giao diện (F39). Token màu/khoảng cách dùng chung với `styles.css` (biến --pc-*).
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Modal,
  NavLink,
  Paper,
  SegmentedControl,
  Table,
  Tabs,
  Tooltip,
  createTheme,
  type MantineColorsTuple,
} from '@mantine/core';

/** Teal y tế: shade 7 = #0B7285 (tương phản 5.6:1 trên nền trắng). */
const brand: MantineColorsTuple = [
  '#e6f4f6',
  '#cde8ec',
  '#9fd2da',
  '#6cb9c6',
  '#43a3b4',
  '#2a93a6',
  '#1a8396',
  '#0b7285',
  '#0a6372',
  '#08515e',
];

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: 7,
  colors: { brand },
  black: '#1B2430',
  fontFamily: "'Be Vietnam Pro', system-ui, 'Segoe UI', Roboto, sans-serif",
  fontFamilyMonospace: "ui-monospace, 'Cascadia Mono', Consolas, monospace",
  fontSizes: { xs: '12px', sm: '13px', md: '14px', lg: '16px', xl: '20px' },
  lineHeights: { xs: '1.4', sm: '1.45', md: '1.5', lg: '1.5', xl: '1.4' },
  headings: {
    fontFamily: "'Be Vietnam Pro', system-ui, 'Segoe UI', Roboto, sans-serif",
    fontWeight: '600',
    sizes: {
      h1: { fontSize: '32px', lineHeight: '1.2' },
      h2: { fontSize: '24px', lineHeight: '1.25' },
      h3: { fontSize: '20px', lineHeight: '1.3' },
      h4: { fontSize: '16px', lineHeight: '1.4' },
      h5: { fontSize: '14px', lineHeight: '1.4' },
    },
  },
  radius: { xs: '4px', sm: '6px', md: '8px', lg: '10px', xl: '12px' },
  defaultRadius: 'sm',
  spacing: { xs: '8px', sm: '12px', md: '16px', lg: '24px', xl: '32px' },
  shadows: {
    xs: '0 1px 2px rgba(16, 24, 40, 0.05)',
    sm: '0 4px 12px rgba(16, 24, 40, 0.08)',
    md: '0 12px 32px rgba(16, 24, 40, 0.12)',
    lg: '0 16px 40px rgba(16, 24, 40, 0.14)',
    xl: '0 24px 56px rgba(16, 24, 40, 0.16)',
  },
  focusRing: 'auto',
  cursorType: 'pointer',
  components: {
    Badge: Badge.extend({
      defaultProps: { radius: 'sm', variant: 'light', size: 'md' },
      styles: { root: { textTransform: 'none', letterSpacing: 0, fontWeight: 500 } },
    }),
    Button: Button.extend({
      defaultProps: { radius: 'sm' },
      styles: { root: { fontWeight: 500 } },
    }),
    ActionIcon: ActionIcon.extend({ defaultProps: { variant: 'subtle', color: 'gray' } }),
    Card: Card.extend({
      defaultProps: { radius: 'lg', withBorder: true, padding: 'lg' },
    }),
    Paper: Paper.extend({ defaultProps: { radius: 'lg' } }),
    Modal: Modal.extend({
      defaultProps: { radius: 'xl', centered: true, overlayProps: { backgroundOpacity: 0.35 } },
    }),
    NavLink: NavLink.extend({ defaultProps: { variant: 'light' } }),
    Table: Table.extend({
      defaultProps: { verticalSpacing: 'sm', horizontalSpacing: 'md', highlightOnHover: true },
    }),
    Tabs: Tabs.extend({ defaultProps: { radius: 'sm' } }),
    SegmentedControl: SegmentedControl.extend({ defaultProps: { radius: 'sm' } }),
    Tooltip: Tooltip.extend({ defaultProps: { openDelay: 300, withArrow: true } }),
  },
});
