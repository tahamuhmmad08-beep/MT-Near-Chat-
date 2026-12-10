import React from 'react';

interface AvatarProps {
  name: string;
  color?: string;
  image?: string;
  online?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  color = '#059669',
  image,
  online = false,
  size = 'md',
}) => {
  const sizeClass = {
    sm: 'w-9 h-9 text-xs',
    md: 'w-11 h-11 text-sm',
    lg: 'w-14 h-14 text-lg',
    xl: 'w-20 h-20 text-2xl',
  }[size];

  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="relative inline-flex shrink-0">
      {image ? (
        <img
          src={image}
          alt={name}
          referrerPolicy="no-referrer"
          className={`${sizeClass} rounded-full object-cover bg-slate-200 dark:bg-slate-800`}
        />
      ) : (
        <div
          style={{ backgroundColor: color }}
          className={`${sizeClass} rounded-full flex items-center justify-center font-semibold text-white select-none`}
        >
          {initials || '?'}
        </div>
      )}
      {online && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111b21]"
        />
      )}
    </div>
  );
};
