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

/** Xanh bầu trời: shade 7 = #0369A1 (tương phản 5.9:1 trên nền trắng); shade 4 #38BDF8 cho hover. */
const brand: MantineColorsTuple = [
  '#f0f9ff',
  '#e0f2fe',
  '#bae6fd',
  '#7dd3fc',
  '#38bdf8',
  '#0ea5e9',
  '#0284c7',
  '#0369a1',
  '#075985',
  '#0c4a6e',
];

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: 7,
  colors: { brand },
  black: '#142235',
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
  radius: { xs: '4px', sm: '8px', md: '10px', lg: '14px', xl: '18px' },
  defaultRadius: 'md',
  spacing: { xs: '8px', sm: '12px', md: '16px', lg: '24px', xl: '32px' },
  shadows: {
    xs: '0 1px 2px rgba(15, 42, 74, 0.05)',
    sm: '0 6px 18px rgba(15, 42, 74, 0.08)',
    md: '0 12px 32px rgba(15, 42, 74, 0.12)',
    lg: '0 16px 40px rgba(15, 42, 74, 0.14)',
    xl: '0 24px 56px rgba(15, 42, 74, 0.16)',
  },
  focusRing: 'auto',
  cursorType: 'pointer',
  components: {
    Badge: Badge.extend({
      defaultProps: { radius: 'xl', variant: 'light', size: 'md' },
      styles: { root: { textTransform: 'none', letterSpacing: 0, fontWeight: 500 } },
    }),
    Button: Button.extend({
      defaultProps: { radius: 'md' },
      styles: { root: { fontWeight: 500 } },
    }),
    ActionIcon: ActionIcon.extend({ defaultProps: { variant: 'subtle', color: 'gray' } }),
    Card: Card.extend({
      defaultProps: { radius: 'lg', withBorder: true, padding: 'lg' },
    }),
    Paper: Paper.extend({ defaultProps: { radius: 'lg' } }),
    Modal: Modal.extend({
      defaultProps: {
        radius: 'xl',
        centered: true,
        overlayProps: { backgroundOpacity: 0.25, blur: 3 },
        transitionProps: {
          transition: 'pop',
          duration: 220,
          timingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
        },
      },
    }),
    NavLink: NavLink.extend({ defaultProps: { variant: 'light' } }),
    Table: Table.extend({
      defaultProps: { verticalSpacing: 'sm', horizontalSpacing: 'md', highlightOnHover: true },
    }),
    Tabs: Tabs.extend({ defaultProps: { radius: 'md' } }),
    SegmentedControl: SegmentedControl.extend({ defaultProps: { radius: 'md' } }),
    Tooltip: Tooltip.extend({ defaultProps: { openDelay: 300, withArrow: true } }),
  },
});
