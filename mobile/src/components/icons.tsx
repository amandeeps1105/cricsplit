import { Circle, Path, Rect, Svg as RNSvg } from "react-native-svg";
import { useColors } from "@/theme/colors";

/**
 * The website's icons (src/components/icons.tsx), the same lines for the app.
 * Generated from the website's file (29 Dec 2026, Under Lights): keep them in step when an icon changes there.
 */
export type IconProps = { size?: number; color?: string; strokeWidth?: number };

function Svg({ size = 20, color, strokeWidth = 1.8, solid, children }: IconProps & { solid?: boolean; children: React.ReactNode }) {
  const c = useColors();
  return (
    <RNSvg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={solid ? "none" : "currentColor"} color={color ?? c.ink}
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children}
    </RNSvg>
  );
}

// The CricSplit icon set: thin 1.8 px lines, round ends, drawn on a 24 x 24 grid.
export const BackIcon = (p: IconProps) => <Svg {...p}><Path d="M15 6l-6 6 6 6" /></Svg>;
export const PlusIcon = (p: IconProps) => <Svg {...p}><Path d="M12 5v14M5 12h14" /></Svg>;
export const ChevronIcon = (p: IconProps) => <Svg {...p}><Path d="M9 6l6 6-6 6" /></Svg>;
export const ChevronDownIcon = (p: IconProps) => <Svg {...p}><Path d="M6 9l6 6 6-6" /></Svg>;
export const CloseIcon = (p: IconProps) => <Svg {...p}><Path d="M6 6l12 12M18 6L6 18" /></Svg>;
export const HelpIcon = (p: IconProps) => <Svg {...p}><Circle cx="12" cy="12" r="9" /><Path d="M9.6 9.4a2.5 2.5 0 014.8.9c0 1.7-2.4 2-2.4 3.7M12 17.2h.01" /></Svg>;
export const MailIcon = (p: IconProps) => <Svg {...p}><Rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><Path d="M4 7.5l8 5.5 8-5.5" /></Svg>;
export const ShieldIcon = (p: IconProps) => <Svg {...p}><Path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" /><Path d="M9 12l2 2 4-4" /></Svg>;
export const DocIcon = (p: IconProps) => <Svg {...p}><Path d="M7 3h7l4 4v14H7z" /><Path d="M14 3v4h4M10 12h5M10 16h5" /></Svg>;
export const LogoutIcon = (p: IconProps) => <Svg {...p}><Path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 16l-4-4 4-4M6 12h10" /></Svg>;
export const TrashIcon = (p: IconProps) => <Svg {...p}><Path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l1 12.5h9l1-12.5M10 10.5v6M14 10.5v6" /></Svg>;
export const CheckIcon = (p: IconProps) => <Svg {...p}><Path d="M5 12.5l4.5 4.5L19 7" /></Svg>;
export const ArrowIcon = (p: IconProps) => <Svg {...p}><Path d="M5 12h14M13 6l6 6-6 6" /></Svg>;
export const ArrowUpRightIcon = (p: IconProps) => <Svg {...p}><Path d="M7 17L17 7M9 7h8v8" /></Svg>;
export const ArrowDownLeftIcon = (p: IconProps) => <Svg {...p}><Path d="M17 7L7 17M15 17H7V9" /></Svg>;
export const HomeIcon = (p: IconProps) => <Svg {...p}><Path d="M4 10.5L12 4l8 6.5V20a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" /></Svg>;
export const PeopleIcon = (p: IconProps) => <Svg {...p}><Circle cx="9" cy="8" r="3.2" /><Path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><Circle cx="17" cy="9" r="2.5" /><Path d="M16.5 14.2c2.6.3 4.5 2.6 4.5 5.8" /></Svg>;
export const UserIcon = (p: IconProps) => <Svg {...p}><Circle cx="12" cy="8.5" r="3.8" /><Path d="M4.5 20.5c.8-3.8 3.9-6 7.5-6s6.7 2.2 7.5 6" /></Svg>;
export const WalletIcon = (p: IconProps) => <Svg {...p}><Rect x="3" y="6" width="18" height="13" rx="3" /><Path d="M3 10h18M7 15h4" /></Svg>;
export const RupeeIcon = (p: IconProps) => <Svg {...p}><Path d="M7 4h10M7 8.5h10M7 13h3.5a4.5 4.5 0 000-9M7 13l7 7" /></Svg>;
// Where a payment stands (owner, 25 Dec 2026; these were umpire's signals, too small to read): a solid circle with the sign cut out
// of it, so it works on any background. No sign = not paid yet.
const Solid = ({ d, ...p }: IconProps & { d: string }) => (
  <Svg {...p} solid><Path fillRule="evenodd" clipRule="evenodd" fill="currentColor" d={`M12 1.5a10.5 10.5 0 100 21 10.5 10.5 0 000-21z${d}`} /></Svg>
);
/** A tick: Paid, or all good. */
export const PaidIcon = (p: IconProps) => <Solid {...p} d="M10.3 17.1l-4.7-4.7 1.8-1.8 2.9 2.9 6.3-6.3 1.8 1.8z" />;
/** A clock: In Review. */
export const ReviewIcon = (p: IconProps) => <Solid {...p} d="M10.8 6.2h2.4v5.2l3.7 2.1-1.2 2.1-4.9-2.8z" />;
/** A cross: Not received. */
export const NotReceivedIcon = (p: IconProps) => <Solid {...p} d="M8.7 6.9L12 10.2l3.3-3.3 1.8 1.8L13.8 12l3.3 3.3-1.8 1.8L12 13.8l-3.3 3.3-1.8-1.8L10.2 12 6.9 8.7z" />;
export const HistoryIcon = (p: IconProps) => <Svg {...p}><Path d="M3 12h4l3-7 4 14 3-7h4" /></Svg>;
export const BellIcon = (p: IconProps) => <Svg {...p}><Path d="M6 16v-5a6 6 0 0112 0v5l1.5 2h-15z" /><Path d="M10 20.5a2 2 0 004 0" /></Svg>;
export const ClockIcon = (p: IconProps) => <Svg {...p}><Circle cx="12" cy="12" r="8.5" /><Path d="M12 7.5V12l3 2" /></Svg>;
export const CalendarIcon = (p: IconProps) => <Svg {...p}><Rect x="3.5" y="5" width="17" height="15" rx="3" /><Path d="M3.5 10h17M8 3v4M16 3v4" /></Svg>;
export const PinIcon = (p: IconProps) => <Svg {...p}><Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z" /><Circle cx="12" cy="10" r="2.3" /></Svg>;
export const LockIcon = (p: IconProps) => <Svg {...p}><Rect x="5" y="11" width="14" height="10" rx="2.5" /><Path d="M8 11V8a4 4 0 018 0v3" /></Svg>;
export const CashIcon = (p: IconProps) => <Svg {...p}><Rect x="2.5" y="6" width="19" height="12" rx="2.5" /><Circle cx="12" cy="12" r="2.6" /><Path d="M6 9.5v5M18 9.5v5" /></Svg>;
export const FlameIcon = (p: IconProps) => <Svg {...p}><Path d="M12 21c4 0 6.5-2.6 6.5-6.3 0-3.7-3-6-4.3-9.7-2.2 1.6-3.2 3.7-3.2 5.6-1-.6-1.7-1.6-2-2.8C7.3 9.6 5.5 12 5.5 14.7 5.5 18.4 8 21 12 21z" /></Svg>;
export const AddPersonIcon = (p: IconProps) => <Svg {...p}><Circle cx="10" cy="8" r="3.4" /><Path d="M3.5 20c.6-3.4 3.3-5.5 6.5-5.5 1.4 0 2.6.4 3.6 1M18 13v6M15 16h6" /></Svg>;
export const EyeIcon = (p: IconProps) => <Svg {...p}><Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><Circle cx="12" cy="12" r="2.8" /></Svg>;
export const EyeOffIcon = (p: IconProps) => <Svg {...p}><Path d="M4 4l16 16M9.9 5.8A9.6 9.6 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 01-2.6 3.4M6.6 6.9C4.1 8.6 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9 9 0 004.4-1.1M10 10.1a2.8 2.8 0 003.9 3.9" /></Svg>;
export const SearchIcon = (p: IconProps) => <Svg {...p}><Circle cx="11" cy="11" r="6" /><Path d="M20 20l-4.5-4.5" /></Svg>;
export const FilterIcon = (p: IconProps) => <Svg {...p}><Path d="M4 7h16M7 12h10M10 17h4" /></Svg>;
export const EditIcon = (p: IconProps) => <Svg {...p}><Path d="M4 20h4L19 9l-4-4L4 16z" /></Svg>;
export const SunIcon = (p: IconProps) => <Svg {...p}><Circle cx="12" cy="12" r="4" /><Path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></Svg>;
export const MoonIcon = (p: IconProps) => <Svg {...p}><Path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" /></Svg>;
export const PhoneIcon = (p: IconProps) => <Svg {...p}><Rect x="6.5" y="2.5" width="11" height="19" rx="3" /><Path d="M11 18.5h2" /></Svg>;
export const MegaphoneIcon = (p: IconProps) => <Svg {...p}><Path d="M3.5 10v4l11 5V5zM14.5 8.5a3.5 3.5 0 010 7M6.5 14.5l1.5 5h3l-1.2-4" /></Svg>;
export const ArchiveIcon = (p: IconProps) => <Svg {...p}><Path d="M3.5 4.5h17v4h-17zM5 8.5V18a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 18V8.5M10 12.5h4" /></Svg>;
export const RefreshIcon = (p: IconProps) => <Svg {...p}><Path d="M20 11a8 8 0 10-2.3 6.3M20 4v7h-7" /></Svg>;
export const AlertIcon = (p: IconProps) => <Svg {...p}><Path d="M12 4l9 16H3z" /><Path d="M12 10v4M12 17h.01" /></Svg>;
export const TogglesIcon = (p: IconProps) => <Svg {...p}><Rect x="3" y="5" width="18" height="6" rx="3" /><Circle cx="16" cy="8" r="1.6" fill="currentColor" /><Rect x="3" y="13" width="18" height="6" rx="3" /><Circle cx="8" cy="16" r="1.6" fill="currentColor" /></Svg>;
export const ReceiptIcon = (p: IconProps) => <Svg {...p}><Path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><Path d="M9 8h6M9 12h6M9 16h3" /></Svg>;
export const SwapIcon = (p: IconProps) => <Svg {...p}><Path d="M7 7h12l-3-3M17 17H5l3 3" /></Svg>;
export const GridIcon = (p: IconProps) => <Svg {...p}><Rect x="4" y="4" width="7" height="7" rx="2" /><Rect x="13" y="4" width="7" height="7" rx="2" /><Rect x="4" y="13" width="7" height="7" rx="2" /><Rect x="13" y="13" width="7" height="7" rx="2" /></Svg>;
export const MoreIcon = (p: IconProps) => <Svg {...p}><Circle cx="5" cy="12" r="1.2" fill="currentColor" /><Circle cx="12" cy="12" r="1.2" fill="currentColor" /><Circle cx="19" cy="12" r="1.2" fill="currentColor" /></Svg>;
export const BackspaceIcon = (p: IconProps) => <Svg {...p}><Path d="M9 5h10a2 2 0 012 2v10a2 2 0 01-2 2H9l-6-7z" /><Path d="M12 9.5l5 5M17 9.5l-5 5" /></Svg>;
export const ChartIcon = (p: IconProps) => <Svg {...p}><Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>;
export const ShareIcon = (p: IconProps) => <Svg {...p}><Path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 14v4.5A2.5 2.5 0 007.5 21h9a2.5 2.5 0 002.5-2.5V14" /></Svg>;
export const PhoneRotateIcon = (p: IconProps) => (
  <Svg {...p}><Rect x="7" y="2.5" width="10" height="19" rx="2.5" /><Path d="M11 18.5h2" /></Svg>
);
export const WhatsAppIcon = (p: IconProps) => (
  <Svg {...p}>
    <Path d="M4 20l1.3-3.9A8 8 0 1112 20a8 8 0 01-3.9-1z" />
    <Path d="M9 10.5c.5 2 2 3.5 4.5 4" />
  </Svg>
);

/** Expense categories. */
export const CATEGORY_META = {
  ground: { label: "Ground Fee", icon: (p: IconProps) => (
    <Svg {...p}><Path d="M3 19h18M5 19v-8l7-5 7 5v8" /><Path d="M10 19v-4h4v4" /></Svg>
  ) },
  balls: { label: "Balls", icon: (p: IconProps) => (
    <Svg {...p}><Circle cx="12" cy="12" r="8" /><Path d="M8 5.2c2.6 3.4 2.6 10.2 0 13.6M16 5.2c-2.6 3.4-2.6 10.2 0 13.6" /></Svg>
  ) },
  umpire: { label: "Umpire", icon: (p: IconProps) => (
    <Svg {...p}><Circle cx="12" cy="6" r="2.5" /><Path d="M12 9.5v5M8 21l4-6.5 4 6.5M6.5 11.5h11" /></Svg>
  ) },
  food: { label: "Food", icon: (p: IconProps) => (
    <Svg {...p}><Path d="M7 3v18M4.5 3v4.5a2.5 2.5 0 005 0V3M17 21V3c-2.2 1.4-3.5 4-3.5 7.5H17" /></Svg>
  ) },
  drinks: { label: "Drinks", icon: (p: IconProps) => (
    <Svg {...p}><Path d="M6.5 4h11l-1.6 16.2a1 1 0 01-1 .8H9.1a1 1 0 01-1-.8z" /><Path d="M7 9h10" /></Svg>
  ) },
  travel: { label: "Travel", icon: (p: IconProps) => (
    <Svg {...p}><Path d="M5 16v-5l2-4h10l2 4v5z" /><Path d="M5 16v2.5M19 16v2.5M8 13h.01M16 13h.01" /></Svg>
  ) },
  equipment: { label: "Kit", icon: (p: IconProps) => (
    <Svg {...p}><Path d="M14 3.5l6.5 6.5-9.5 9.5-3-3z" /><Path d="M8 16l-4.5 4.5" /></Svg>
  ) },
  other: { label: "Other", icon: (p: IconProps) => (
    <Svg {...p}><Circle cx="5" cy="12" r="1.3" fill="currentColor" /><Circle cx="12" cy="12" r="1.3" fill="currentColor" /><Circle cx="19" cy="12" r="1.3" fill="currentColor" /></Svg>
  ) },
} as const;

export type Category = keyof typeof CATEGORY_META;

/** App only: the camera on a photo (Profile). */
export const CameraIcon = (p: IconProps) => <Svg strokeWidth={2.2} {...p}><Path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><Circle cx="12" cy="13" r="3.5" /></Svg>;

/** Verified: a green badge with a white tick (website `Seal`, owner's pick of four, 24 Dec 2026). */
export function Seal({ size = 18 }: { size?: number }) {
  const c = useColors();
  return (
    <RNSvg width={size} height={size} viewBox="0 0 24 24">
      <Path fill={c.seal} stroke={c.seal} strokeWidth={1.4} strokeLinejoin="round"
        d="M12 1.8l2.5 1.9 3.1-.3 1.2 2.9 2.9 1.2-.3 3.1L23.2 12l-1.8 2.4.3 3.1-2.9 1.2-1.2 2.9-3.1-.3L12 23.2l-2.5-1.9-3.1.3-1.2-2.9-2.9-1.2.3-3.1L.8 12l1.8-2.4-.3-3.1 2.9-1.2 1.2-2.9 3.1.3z" />
      <Path fill="none" stroke="#fff" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" d="M7.6 12.4l3 3 5.8-6.2" />
    </RNSvg>
  );
}
