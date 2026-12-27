export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0B1220" />
      <path d="M7.5 22.5 16 6.5l8.5 16H7.5Z" fill="#0052FF" />
      <path d="M12.2 22.5 16 14.8l3.8 7.7h-7.6Z" fill="#F7F8FA" />
      <path d="M16 6.5v16" stroke="#F7F8FA" strokeWidth="1.2" />
    </svg>
  );
}
