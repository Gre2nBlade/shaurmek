import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../store/AppContext';
import { useSwipeDismiss } from '../../hooks/useSwipeDismiss';
import {
  IconAnalytics,
  IconCatalog,
  IconChevronRight,
  IconClose,
  IconFlame,
  IconLogout,
  IconPlus,
  IconSettings,
} from '../icons/AppIcons';

export const MobileMoreSheet: React.FC = () => {
  const navigate = useNavigate();
  const {
    currentUser,
    isManager,
    logout,
    mobileMoreOpen,
    setMobileMoreOpen,
    setAccountSettingsOpen,
    hotOffers,
    dishAvailabilities,
    openNewSupply,
    connectionMode,
    activeShift,
    cycleShift,
  } = useApp();

  const { panelRef, backdropRef, animateClose, gestureHandlers } = useSwipeDismiss({
    open: mobileMoreOpen,
    onClose: () => setMobileMoreOpen(false),
    axis: 'down',
    edgeSheet: true,
    enabled: mobileMoreOpen,
  });

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') animateClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMoreOpen, animateClose]);

  if (!mobileMoreOpen) return null;

  const stoplistCount = dishAvailabilities.filter((d) => d.inStoplist).length;

  const go = (path: string) => {
    animateClose();
    navigate(path);
  };

  const connLabel =
    connectionMode === 'demo' ? 'Демо · Локально' : connectionMode === 'online' ? 'Онлайн' : 'Нет связи';
  const connDot =
    connectionMode === 'demo'
      ? 'bg-brand-amber'
      : connectionMode === 'online'
        ? 'bg-status-fresh'
        : 'bg-status-critical';
  const connText =
    connectionMode === 'demo'
      ? 'text-status-expiring'
      : connectionMode === 'online'
        ? 'text-status-fresh'
        : 'text-status-critical';

  return (
    <div
      ref={backdropRef}
      className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/40"
      onClick={animateClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Дополнительные разделы"
        onClick={(e) => e.stopPropagation()}
        style={{ touchAction: 'pan-x' }}
        {...gestureHandlers}
        className="w-full bg-surface-card border-t border-border-subtle rounded-t-2xl p-lg pb-[calc(24px+48px)] -mb-[48px] flex flex-col gap-md will-change-transform"
      >
        <div
          data-swipe-handle
          className="py-xs flex justify-center cursor-grab active:cursor-grabbing"
        >
          <div className="w-10 h-1 rounded-full bg-border-strong" />
        </div>

        <div data-swipe-handle className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-foreground-primary">Ещё разделы</h2>
          <button
            type="button"
            onClick={animateClose}
            aria-label="Закрыть меню"
            className="touch-press w-10 h-10 rounded-lg border border-border-subtle flex items-center justify-center text-foreground-secondary cursor-pointer"
          >
            <IconClose size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-sm">
          <button
            type="button"
            onClick={() => go('/stoplist')}
            className="touch-press flex items-center justify-between p-md rounded-xl bg-background-canvas border border-border-subtle text-left cursor-pointer"
          >
            <div className="flex items-center gap-md">
              <span className="w-9 h-9 rounded-lg bg-status-critical-bg text-brand-tomato flex items-center justify-center">
                <IconFlame size={19} />
              </span>
              <div>
                <div className="text-[14px] font-semibold text-foreground-primary">Горячие и Стоп-лист</div>
                <div className="text-[12px] text-foreground-secondary">Приоритет продаж и стоп-лист</div>
              </div>
            </div>
            <div className="flex items-center gap-sm">
              <span className="px-sm py-xs rounded-full bg-status-critical-bg text-status-critical font-mono text-[11px] font-medium tabular-nums">
                {hotOffers.length}/{stoplistCount}
              </span>
              <IconChevronRight size={16} className="text-foreground-secondary" />
            </div>
          </button>

          {isManager && (
            <>
              <button
                type="button"
                onClick={() => go('/catalog')}
                className="touch-press flex items-center justify-between p-md rounded-xl bg-background-canvas border border-border-subtle text-left cursor-pointer"
              >
                <div className="flex items-center gap-md">
                  <span className="w-9 h-9 rounded-lg bg-surface-muted text-foreground-primary flex items-center justify-center">
                    <IconCatalog size={19} />
                  </span>
                  <div>
                    <div className="text-[14px] font-semibold text-foreground-primary">Меню и Техкарты</div>
                    <div className="text-[12px] text-foreground-secondary">Блюда, рецептуры и продукты</div>
                  </div>
                </div>
                <IconChevronRight size={16} className="text-foreground-secondary" />
              </button>

              <button
                type="button"
                onClick={() => go('/analytics')}
                className="touch-press flex items-center justify-between p-md rounded-xl bg-background-canvas border border-border-subtle text-left cursor-pointer"
              >
                <div className="flex items-center gap-md">
                  <span className="w-9 h-9 rounded-lg bg-surface-muted text-foreground-primary flex items-center justify-center">
                    <IconAnalytics size={19} />
                  </span>
                  <div>
                    <div className="text-[14px] font-semibold text-foreground-primary">Аналитика</div>
                    <div className="text-[12px] text-foreground-secondary">Списания, дефицит и прогноз</div>
                  </div>
                </div>
                <IconChevronRight size={16} className="text-foreground-secondary" />
              </button>
            </>
          )}
        </div>

        {isManager && (
          <button
            type="button"
            onClick={() => {
              animateClose();
              openNewSupply();
            }}
            className="touch-press w-full h-[44px] rounded-xl bg-primary text-surface-card text-[14px] font-semibold flex items-center justify-center gap-sm cursor-pointer"
          >
            <IconPlus size={16} />
            <span>Принять поставку</span>
          </button>
        )}

        {currentUser && (
          <div className="px-md py-sm rounded-xl bg-surface-muted/70 border border-border-subtle flex items-center justify-between gap-sm">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-foreground-primary truncate">
                {currentUser.fullName}
              </div>
              <div className="text-[11px] font-medium text-foreground-secondary">
                {isManager ? 'Управляющий' : 'Кассир'}
              </div>
            </div>
            <div className="flex items-center gap-xs shrink-0">
              <button
                type="button"
                onClick={() => {
                  animateClose();
                  setAccountSettingsOpen(true);
                }}
                title="Настройки аккаунта"
                aria-label="Настройки аккаунта"
                className="touch-press w-[34px] h-[34px] rounded-lg border border-border-subtle bg-surface-card text-foreground-secondary hover:text-foreground-primary flex items-center justify-center cursor-pointer"
              >
                <IconSettings size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  animateClose();
                  logout();
                }}
                className="touch-press h-[34px] px-md rounded-lg border border-border-subtle bg-surface-card text-[12px] font-semibold text-foreground-secondary hover:text-status-critical inline-flex items-center gap-xs cursor-pointer"
              >
                <IconLogout size={14} />
                <span>Выйти</span>
              </button>
            </div>
          </div>
        )}

        <div className="pt-sm border-t border-border-subtle flex items-center justify-between text-[12px] gap-sm">
          <span className={`inline-flex items-center gap-xs font-medium ${connText}`}>
            <span className={`w-2 h-2 rounded-full ${connDot}`} />
            {connLabel}
          </span>
          <button
            type="button"
            onClick={cycleShift}
            title={
              activeShift.id === 'closed'
                ? 'Вне рабочего графика (нажмите, чтобы переключить на Полную смену)'
                : 'Нажмите, чтобы переключить автосмену по времени и Полную (09:00 – 23:00)'
            }
            className={`font-mono hover:text-foreground-primary underline decoration-dotted tabular-nums whitespace-nowrap cursor-pointer ${
              activeShift.id === 'closed' ? 'text-status-expiring' : 'text-foreground-secondary'
            }`}
          >
            Смена · {activeShift.label}: {activeShift.hours}
          </button>
        </div>
      </div>
    </div>
  );
};
