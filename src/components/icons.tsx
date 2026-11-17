import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      {children}
    </svg>
  );
}

export const BackIcon = (p: IconProps) => <Svg {...p}><path d="M15 5l-7 7 7 7" /></Svg>;
export const PlusIcon = (p: IconProps) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const ChevronIcon = (p: IconProps) => <Svg {...p}><path d="M9 5l7 7-7 7" /></Svg>;
export const HelpIcon = (p: IconProps) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8M12 17.2h.01" /></Svg>;
export const MailIcon = (p: IconProps) => <Svg {...p}><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="M4 7l8 6 8-6" /></Svg>;
export const ShieldIcon = (p: IconProps) => <Svg {...p}><path d="M12 3.5l7 2.8v5.4c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6.3z" /></Svg>;
export const DocIcon = (p: IconProps) => <Svg {...p}><path d="M7 3.5h7l4 4v13H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M14 3.5v4h4M9.5 12h5M9.5 15.5h5" /></Svg>;
export const LogoutIcon = (p: IconProps) => <Svg {...p}><path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14M10 16l-4-4 4-4M6 12h9.5" /></Svg>;
export const TrashIcon = (p: IconProps) => <Svg {...p}><path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l1 12.5h9l1-12.5M10 10.5v6M14 10.5v6" /></Svg>;
export const CheckIcon = (p: IconProps) => <Svg {...p}><path d="M5 12.5l4.5 4.5L19 7" /></Svg>;
export const ShareIcon = (p: IconProps) => (
  <Svg {...p}><path d="M12 15V4M8 8l4-4 4 4" /><path d="M5 13v5a2 2 0 002 2h10a2 2 0 002-2v-5" /></Svg>
);
export const PhoneRotateIcon = (p: IconProps) => (
  <Svg {...p}><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></Svg>
);
export const WhatsAppIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20l1.3-3.9A8 8 0 1112 20a8 8 0 01-3.9-1z" />
    <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.3-2-1-1 .8a4 4 0 01-2-2l.8-1-1-2L9 9.5z" />
  </Svg>
);

/** Expense categories, drawn as cricket-ground objects. */
export const CATEGORY_META = {
  ground: { label: "Ground", icon: (p: IconProps) => (
    <Svg {...p}><path d="M8 20V6M12 20V6M16 20V6" /><path d="M7.5 5.5h4M12.5 5.5h4" /><path d="M5 20h14" /></Svg>
  ) },
  balls: { label: "Balls", icon: (p: IconProps) => (
    <Svg {...p}><circle cx="12" cy="12" r="8" /><path d="M8.5 5.5c2 4 2 9 0 13M15.5 5.5c-2 4-2 9 0 13" strokeDasharray="1.5 2" /></Svg>
  ) },
  umpire: { label: "Umpire", icon: (p: IconProps) => (
    <Svg {...p}><circle cx="12" cy="7" r="3" /><path d="M6 20c0-4 2.7-6.5 6-6.5s6 2.5 6 6.5" /><path d="M5 9.5h14" /></Svg>
  ) },
  food: { label: "Food", icon: (p: IconProps) => (
    <Svg {...p}><circle cx="12" cy="13" r="6.5" /><circle cx="12" cy="13" r="3" /><path d="M3 5v5M5 5v5M4 10v9M20 5c-1.5 1-2 3-2 5h2v9" /></Svg>
  ) },
  drinks: { label: "Drinks", icon: (p: IconProps) => (
    <Svg {...p}><path d="M7 4h10l-1.3 15.2a1.5 1.5 0 01-1.5 1.3H9.8a1.5 1.5 0 01-1.5-1.3z" /><path d="M7.4 9h9.2" /></Svg>
  ) },
  travel: { label: "Travel", icon: (p: IconProps) => (
    <Svg {...p}><path d="M4 15l1.6-5A2 2 0 017.5 8.5h9a2 2 0 011.9 1.5L20 15v3H4z" /><circle cx="8" cy="18" r="1.5" /><circle cx="16" cy="18" r="1.5" /></Svg>
  ) },
  equipment: { label: "Kit", icon: (p: IconProps) => (
    <Svg {...p}><path d="M15 3l6 6-9.5 9.5a2 2 0 01-2.8 0L5.5 15.3a2 2 0 010-2.8z" /><path d="M7 17l-4 4" /></Svg>
  ) },
  other: { label: "Other", icon: (p: IconProps) => (
    <Svg {...p}><circle cx="6" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18" cy="12" r="1.3" /></Svg>
  ) },
} as const;

export type Category = keyof typeof CATEGORY_META;
