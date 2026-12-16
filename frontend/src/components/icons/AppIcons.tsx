import React from 'react';
import {
  BookBookmark,
  Box,
  ChartBar,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock,
  LayoutGrid,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  TriangleAlert,
  Truck,
  X,
} from 'runeicons-react';

interface IconWrapProps {
  size?: number;
  className?: string;
}

const wrap = (
  Comp: React.ComponentType<{ size?: number }>,
  defaultSize = 20
): React.FC<IconWrapProps> => {
  return ({ size = defaultSize, className = '' }) => (
    <span className={`inline-flex items-center justify-center shrink-0 ${className}`} aria-hidden="true">
      <Comp size={size} />
    </span>
  );
};

export const IconDashboard = wrap(LayoutGrid, 20);
export const IconOrders = wrap(ShoppingBag, 20);
export const IconInventory = wrap(Box, 20);
export const IconSupplies = wrap(Truck, 20);
export const IconCatalog = wrap(BookBookmark, 20);
export const IconAnalytics = wrap(ChartBar, 20);
export const IconPlus = wrap(Plus, 16);
export const IconSearch = wrap(Search, 18);
export const IconClose = wrap(X, 18);
export const IconCheck = wrap(Check, 16);
export const IconCircleCheck = wrap(CircleCheck, 22);
export const IconChevronDown = wrap(ChevronDown, 16);
export const IconChevronRight = wrap(ChevronRight, 16);
export const IconAlert = wrap(TriangleAlert, 16);
export const IconClock = wrap(Clock, 16);
export const IconPlay = wrap(Play, 14);
export const IconPause = wrap(Pause, 14);
export const IconRefresh = wrap(RefreshCw, 15);
export const IconTrash = wrap(Trash2, 16);

export const IconFlame: React.FC<IconWrapProps> = ({ size = 20, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <path d="M12 22c4.42 0 7.5-3.13 7.5-7.4 0-3.5-2.2-6.75-4.95-9.1-.35-.3-.88-.05-.88.41 0 1.44-.65 2.59-1.7 3.09-.33.16-.72-.06-.75-.43-.2-2.55-1.35-4.7-3.05-6.17-.36-.31-.91-.03-.87.44.28 3.2-1.2 5.3-2.5 6.95C3.55 11.35 2.5 13 2.5 14.9 2.5 19.05 6.2 22 12 22Z" />
    <path d="M12 22c-2.2 0-3.8-1.55-3.8-3.65 0-1.65.95-3.05 2.35-4.15.27-.21.67-.02.67.32 0 .95.55 1.73 1.45 2.08.28.11.58-.11.57-.41-.02-.65.16-1.28.51-1.82.18-.28.59-.26.74.04.8 1.55 1.31 2.85 1.31 4.04 0 2.05-1.6 3.55-3.8 3.55Z" />
  </svg>
);

export const IconBell: React.FC<IconWrapProps> = ({ size = 20, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

export const IconMoreDots: React.FC<IconWrapProps> = ({ size = 20, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <circle cx="5" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="19" cy="12" r="1.2" fill="currentColor" />
  </svg>
);

export const IconLogout: React.FC<IconWrapProps> = ({ size = 18, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

export const IconSettings: React.FC<IconWrapProps> = ({ size = 18, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 .99-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51.99H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

export const ShaurmekLogo: React.FC<{ size?: number; className?: string }> = ({
  size = 32,
  className = '',
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 256 256"
    width={size}
    height={size}
    role="img"
    aria-label="Шаурмек"
    className={`shrink-0 ${className}`}
  >
    <circle fill="#7B2D8E" cx="128" cy="116" r="14" />
    <path fill="none" stroke="#7B2D8E" strokeWidth="28" d="M128 116 A24 24 0 0 0 80 116" />
    <path fill="none" stroke="#22A45D" strokeWidth="28" d="M80 116 A48 48 0 0 0 176 116" />
    <path fill="none" stroke="#F0432A" strokeWidth="28" d="M176 116 A72 72 0 0 0 32 116" />
    <path fill="none" stroke="#FFA81F" strokeWidth="28" d="M32 116 A96 96 0 0 0 224 116" />
    <circle fill="#FFA81F" cx="224" cy="116" r="14" />
  </svg>
);
