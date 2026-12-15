import React from 'react';
import { IconCircleCheck } from '../icons/AppIcons';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="bg-surface-card border border-border-subtle rounded-xl p-xl flex flex-col items-center justify-center text-center gap-sm">
    <div className="w-12 h-12 rounded-full bg-surface-muted flex items-center justify-center text-status-fresh">
      <IconCircleCheck size={24} />
    </div>
    <h3 className="text-[16px] font-semibold text-foreground-primary">{title}</h3>
    <p className="text-[13px] text-foreground-secondary max-w-[320px]">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-xs h-[36px] px-md rounded-lg bg-surface-card border border-border-subtle text-[13px] font-medium text-foreground-primary hover:bg-surface-muted cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);
