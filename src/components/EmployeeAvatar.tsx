import React, { useState } from 'react';
import { ORGANIZATION } from '../data/organization';
import { getInitials } from '../utils/dateUtils';

interface EmployeeAvatarProps {
  name: string;
  photoPath?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-12 h-12 text-sm',
};

export const EmployeeAvatar: React.FC<EmployeeAvatarProps> = ({
  name,
  photoPath,
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);

  if (photoPath && !failed) {
    return (
      <img
        src={photoPath}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-lg object-cover object-top border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-semibold inline-flex items-center justify-center shrink-0 select-none`}
    >
      {getInitials(name)}
    </span>
  );
};

interface BrandLogoProps {
  size?: 'sm' | 'md';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md' }) => {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';

  return (
    <span
      className={`${dim} bg-white border border-slate-200 dark:border-slate-700 rounded-lg p-1 inline-flex items-center justify-center shrink-0`}
    >
      {!failed ? (
        <img
          src={ORGANIZATION.logoPath}
          alt={`${ORGANIZATION.shortName} logo`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain"
        />
      ) : (
        <span className="font-display text-sm font-extrabold text-[#B8331A]">K</span>
      )}
    </span>
  );
};
