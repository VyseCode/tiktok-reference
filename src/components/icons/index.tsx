import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 24, ...props }: IconProps, children: React.ReactNode) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function HomeIcon(props: IconProps) {
  return base(props, <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></>);
}
export function UsersIcon(props: IconProps) {
  return base(props, <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" /><path d="M16 5.2a3.5 3.5 0 0 1 0 5.9" /><path d="M17.5 15.3c2 .6 3.4 2.2 4 4.7" /></>);
}
export function SearchIcon(props: IconProps) {
  return base(props, <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></>);
}
export function BellIcon(props: IconProps) {
  return base(props, <><path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /></>);
}
export function PlusIcon(props: IconProps) {
  return base(props, <path d="M12 5v14M5 12h14" />);
}
export function HeartIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg width={props.size ?? 24} height={props.size ?? 24} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 20.7C6.4 17 3 13.6 3 9.9 3 7.2 5 5 7.6 5c1.7 0 3.4.9 4.4 2.4C13 5.9 14.7 5 16.4 5 19 5 21 7.2 21 9.9c0 3.7-3.4 7.1-9 10.8Z" />
    </svg>
  );
}
export function CommentIcon(props: IconProps) {
  return base(props, <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.1-5.3A8.5 8.5 0 1 1 21 11.5Z" />);
}
export function ShareIcon(props: IconProps) {
  return base(props, <><path d="M13 5.5 20 12l-7 6.5v-4C7 14.5 4.5 16 3 19c0-7 3-11 10-11.5v-2Z" /></>);
}
export function BookmarkIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg width={props.size ?? 24} height={props.size ?? 24} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M6 3h12v18l-6-4.5L6 21V3Z" />
    </svg>
  );
}
export function PlayIcon(props: IconProps) {
  return (
    <svg width={props.size ?? 24} height={props.size ?? 24} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M7 4.8v14.4c0 .9 1 1.5 1.8 1L20 13a1.2 1.2 0 0 0 0-2L8.8 3.8C8 3.3 7 3.9 7 4.8Z" />
    </svg>
  );
}
export function PauseIcon(props: IconProps) {
  return (
    <svg width={props.size ?? 24} height={props.size ?? 24} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}
export function VolumeIcon(props: IconProps) {
  return base(props, <><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></>);
}
export function MuteIcon(props: IconProps) {
  return base(props, <><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="m16 9 5 6M21 9l-5 6" /></>);
}
export function MusicIcon(props: IconProps) {
  return base(props, <><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>);
}
export function LiveIcon(props: IconProps) {
  return base(props, <><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" /><path d="M8.2 15.8a5.4 5.4 0 0 1 0-7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6" /><path d="M5.4 18.6a9.4 9.4 0 0 1 0-13.2M18.6 5.4a9.4 9.4 0 0 1 0 13.2" /></>);
}
export function GearIcon(props: IconProps) {
  return base(props, <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></>);
}
export function XIcon(props: IconProps) {
  return base(props, <path d="M5 5l14 14M19 5 5 19" />);
}
export function ChevronDownIcon(props: IconProps) {
  return base(props, <path d="m6 9 6 6 6-6" />);
}
export function ChevronLeftIcon(props: IconProps) {
  return base(props, <path d="m14 6-6 6 6 6" />);
}
export function ChevronRightIcon(props: IconProps) {
  return base(props, <path d="m10 6 6 6-6 6" />);
}
export function CheckIcon(props: IconProps) {
  return base(props, <path d="m4.5 12.5 5 5 10-11" />);
}
export function SendIcon(props: IconProps) {
  return base(props, <><path d="M21 3 10.5 13.5" /><path d="M21 3 14 21l-3.5-7.5L3 10 21 3Z" /></>);
}
export function TrashIcon(props: IconProps) {
  return base(props, <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></>);
}
export function EyeIcon(props: IconProps) {
  return base(props, <><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></>);
}
export function ClockIcon(props: IconProps) {
  return base(props, <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>);
}
export function ChartIcon(props: IconProps) {
  return base(props, <><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></>);
}
export function HistoryIcon(props: IconProps) {
  return base(props, <><path d="M3.5 12a8.5 8.5 0 1 1 2.5 6" /><path d="M3.5 12H8M3.5 12l1.5-4" /><path d="M12 8v4l3 2" /></>);
}
export function SparkleIcon(props: IconProps) {
  return base(props, <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3Z" />);
}
export function InfoIcon(props: IconProps) {
  return base(props, <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><circle cx="12" cy="8" r="0.6" fill="currentColor" /></>);
}
export function ExpandIcon(props: IconProps) {
  return base(props, <><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></>);
}
export function LogoutIcon(props: IconProps) {
  return base(props, <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></>);
}
export function KeyboardIcon(props: IconProps) {
  return base(props, <><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6" /></>);
}
export function PulseLogo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="none" stroke="#fe2c55" strokeWidth="3" strokeDasharray="62 20" strokeLinecap="round" transform="rotate(-40 16 16)" />
      <circle cx="16" cy="16" r="7.5" fill="none" stroke="#25f4ee" strokeWidth="3" strokeDasharray="34 14" strokeLinecap="round" transform="rotate(120 16 16)" />
      <circle cx="16" cy="16" r="2.6" fill="#ffffff" />
    </svg>
  );
}
