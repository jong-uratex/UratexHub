import React from 'react';

interface UratexBrandMarkProps {
  className?: string;
  variant?: 'default' | 'monochrome-white' | 'monochrome-dark';
}

export const APP_LOGO_URL = '/assets/aistudio/uratex-primary-oval-512x512_760e2863.png';

export const UratexBrandMark: React.FC<UratexBrandMarkProps> = ({
  className = 'w-8 h-8',
}) => {
  return (
    <img
      src={APP_LOGO_URL}
      alt="UratexHub Logo"
      className={`${className} rounded-lg bg-white object-contain p-0.5 shadow-xs border border-black/5`}
      draggable={false}
    />
  );
};
