interface UserAvatarProps {
  name: string;
  photoDataUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-14 h-14 text-base',
  xl: 'w-24 h-24 text-2xl',
};

export function UserAvatar({
  name,
  photoDataUrl,
  size = 'md',
  className = '',
}: UserAvatarProps) {
  const sizeClass = SIZE_CLASSES[size];

  if (photoDataUrl) {
    return (
      <img
        src={photoDataUrl}
        alt={name}
        className={`${sizeClass} rounded-full object-cover border border-white/25 bg-navy-800 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClass} rounded-full bg-teal-700 text-white font-display font-bold flex items-center justify-center border border-white/20 shrink-0 select-none ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}
