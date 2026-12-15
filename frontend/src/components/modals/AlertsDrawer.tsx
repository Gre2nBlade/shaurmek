import React, { useEffect, useMemo, useRef } from 'react';
import { formatAlertLevel, useApp } from '../../store/AppContext';
import { useIsMobile, useSwipeDismiss } from '../../hooks/useSwipeDismiss';
import { IconClose } from '../icons/AppIcons';
import { EmptyState } from './EmptyState';

const LEVEL_RANK: Record<string, number> = {
  CRITICAL: 0,
  EXPIRED: 1,
  WARNING: 2,
};

export const AlertsDrawer: React.FC = () => {
  const { alertsOpen, setAlertsOpen, alerts, acknowledgeAlert, acknowledgeAllAlerts } = useApp();
  const scrollRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  const { panelRef, backdropRef, animateClose, gestureHandlers } = useSwipeDismiss({
    open: alertsOpen,
    onClose: () => setAlertsOpen(false),
    axis: 'down',
    edgeSheet: isMobile,
    enabled: alertsOpen && isMobile,
    scrollContainerRef: scrollRef,
  });

  useEffect(() => {
    if (!alertsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        animateClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [alertsOpen, animateClose]);

  const sortedAlerts = useMemo(() => {
    return [...alerts].sort((a, b) => {
      if (a.acknowledged !== b.acknowledged) {
        return a.acknowledged ? 1 : -1;
      }
      const rankA = LEVEL_RANK[a.level] ?? 9;
      const rankB = LEVEL_RANK[b.level] ?? 9;
      if (rankA !== rankB) return rankA - rankB;
      return new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime();
    });
  }, [alerts]);

  if (!alertsOpen) return null;

  const unreadAlerts = sortedAlerts.filter((a) => !a.acknowledged);
  const readAlerts = sortedAlerts.filter((a) => a.acknowledged);

  const renderCard = (al: (typeof sortedAlerts)[number]) => {
    const isCrit = al.level === 'CRITICAL' || al.level === 'EXPIRED';
    return (
      <div
        key={al.id}
        className={`p-md rounded-xl border flex items-center justify-between gap-md transition-opacity ${
          al.acknowledged ? 'opacity-60' : ''
        } ${
          isCrit
            ? 'bg-status-critical-bg border-status-critical/30'
            : 'bg-status-expiring-bg border-status-expiring/30'
        }`}
      >
        <div className="flex flex-col gap-1 min-w-0">
          <span
            className={`text-[14px] font-semibold ${
              isCrit ? 'text-status-critical' : 'text-status-expiring'
            }`}
          >
            {formatAlertLevel(al.level)} · {al.message}
          </span>
          <span className="text-[13px] text-foreground-secondary">{al.details}</span>
        </div>
        {!al.acknowledged ? (
          <button
            type="button"
            onClick={() => acknowledgeAlert(al.id)}
            className="touch-press shrink-0 h-[34px] px-md rounded-lg bg-surface-card border border-border-subtle text-[12px] font-medium text-foreground-primary hover:bg-surface-muted cursor-pointer"
          >
            Прочитано
          </button>
        ) : (
          <span className="shrink-0 text-[11px] font-medium text-foreground-muted">Прочитано</span>
        )}
      </div>
    );
  };

  return (
    <div
      ref={backdropRef}
      onClick={animateClose}
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end bg-black/35"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Уведомления о сроках годности"
        onClick={(e) => e.stopPropagation()}
        style={isMobile ? { touchAction: 'pan-x' } : undefined}
        {...gestureHandlers}
        className="w-full max-h-[82vh] pb-[48px] -mb-[48px] sm:pb-0 sm:mb-0 sm:max-h-none sm:max-w-[480px] sm:h-full bg-surface-card border-t sm:border-t-0 sm:border-l border-border-subtle rounded-t-2xl sm:rounded-none shadow-2xl flex flex-col will-change-transform"
      >
        {/* Mobile bottom-sheet drag handle */}
        <div
          data-swipe-handle
          className="sm:hidden pt-sm pb-xs flex justify-center cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-10 h-1 rounded-full bg-border-strong" />
        </div>

        <header
          data-swipe-handle
          className="px-lg sm:px-xl py-md sm:py-lg border-b border-border-subtle flex items-center justify-between gap-sm shrink-0"
        >
          <h2 className="text-[18px] font-semibold text-foreground-primary">Уведомления</h2>
          <div className="flex items-center gap-sm">
            {unreadAlerts.length > 0 && (
              <button
                type="button"
                onClick={acknowledgeAllAlerts}
                className="text-[13px] font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap"
              >
                Прочитать все
              </button>
            )}
            <button
              type="button"
              onClick={animateClose}
              aria-label="Закрыть уведомления"
              className="touch-press w-10 h-10 rounded-lg border border-border-subtle flex items-center justify-center text-foreground-secondary hover:bg-surface-muted cursor-pointer"
            >
              <IconClose size={18} />
            </button>
          </div>
        </header>

        <div ref={scrollRef} className="p-lg sm:p-xl overflow-y-auto flex-1 flex flex-col gap-md">
          {sortedAlerts.length === 0 ? (
            <EmptyState title="Уведомлений нет" description="Все активные партии в норме" />
          ) : (
            <>
              {unreadAlerts.map(renderCard)}
              {readAlerts.length > 0 && (
                <>
                  <div className="flex items-center gap-sm pt-sm">
                    <div className="h-px flex-1 bg-border-subtle" />
                    <span className="text-[11px] font-medium text-foreground-muted">Прочитанные</span>
                    <div className="h-px flex-1 bg-border-subtle" />
                  </div>
                  {readAlerts.map(renderCard)}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
