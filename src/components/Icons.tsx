import type { ReactNode, SVGProps } from 'react';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  size?: number;
}

function StrokeIcon({ size = 20, children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="118" fill="#1D2A33" />
      <circle cx="416" cy="96" r="150" fill="#E8623C" opacity="0.12" />
      <rect x="108" y="320" width="88" height="88" rx="24" fill="#EFE3CE" />
      <rect x="208" y="248" width="88" height="160" rx="24" fill="#F5C554" />
      <rect x="308" y="166" width="88" height="242" rx="24" fill="#E8623C" />
      <path d="M394 84l15 37 37 15-37 15-15 37-15-37-37-15 37-15z" fill="#F8D77F" />
      <circle cx="438" cy="184" r="7" fill="#F8D77F" opacity="0.75" />
    </svg>
  );
}

export function IconGear(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.7 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.7h.01A1.7 1.7 0 0 0 10.04 3.14V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15z" />
    </StrokeIcon>
  );
}

export function IconArrowRight(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </StrokeIcon>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </StrokeIcon>
  );
}

export function IconUpload(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 16V4M7 9l5-5 5 5" />
      <path d="M4 16.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2.5" />
    </StrokeIcon>
  );
}

export function IconImage(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M21 15l-4.5-4.5L6 20" />
    </StrokeIcon>
  );
}

export function IconText(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M5 6h14M5 11h14M5 16h9" />
      <path d="M18.5 15.5v5M16 18h5" />
    </StrokeIcon>
  );
}

export function IconClose(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </StrokeIcon>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4.5 12.5l5 5 10-11" />
    </StrokeIcon>
  );
}

export function IconBulb(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M9 18h6M10 21h4" />
      <path d="M8.2 14.8a6 6 0 1 1 7.6 0c-.5.4-.8 1-.8 1.7V17H9v-.5c0-.7-.3-1.3-.8-1.7z" />
    </StrokeIcon>
  );
}

export function IconEye(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.7" />
    </StrokeIcon>
  );
}

export function IconEyeOff(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M3 3l18 18" />
      <path d="M10.6 6.1A10 10 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-2.4 3.2M6.5 7.5A15.6 15.6 0 0 0 2.5 12s3.5 6 9.5 6c1.2 0 2.3-.2 3.3-.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </StrokeIcon>
  );
}

export function IconLock(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7M12 14.5v2.5" />
    </StrokeIcon>
  );
}

export function IconShield(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 3l7.5 3v5.2c0 4.6-3.1 8-7.5 9.8-4.4-1.8-7.5-5.2-7.5-9.8V6L12 3z" />
      <path d="M9 12l2.1 2.1L15.2 10" />
    </StrokeIcon>
  );
}

export function IconSpark(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 3l2.1 5.9L20 11l-5.9 2.1L12 19l-2.1-5.9L4 11l5.9-2.1L12 3z" />
      <path d="M19 3v3M17.5 4.5h3" />
    </StrokeIcon>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 3.8l9.2 16H2.8L12 3.8z" />
      <path d="M12 9.5v4.5M12 17.2v.1" />
    </StrokeIcon>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.8v.1" />
    </StrokeIcon>
  );
}

export function IconRotate(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M3.5 12a8.5 8.5 0 0 1 14.6-5.9L21 9" />
      <path d="M21 4v5h-5" />
      <path d="M20.5 12a8.5 8.5 0 0 1-14.6 5.9L3 15" />
      <path d="M3 20v-5h5" />
    </StrokeIcon>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 7h16M9 7V4.8h6V7M6.5 7l.8 12.2a1.5 1.5 0 0 0 1.5 1.3h6.4a1.5 1.5 0 0 0 1.5-1.3L17.5 7M10 11v5.5M14 11v5.5" />
    </StrokeIcon>
  );
}

export function IconFileText(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M9 12h6M9 16h6" />
    </StrokeIcon>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M6 9l6 6 6-6" />
    </StrokeIcon>
  );
}
