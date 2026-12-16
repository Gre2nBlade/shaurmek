import React, { useEffect, useRef } from 'react';
import { useApp } from '../../store/AppContext';
import { IconClock, IconPause, IconPlay, IconPlus } from '../icons/AppIcons';

export const SimulatorPopover: React.FC = () => {
  const {
    simulatorRunning,
    simulatorSpeed,
    toggleSimulator,
    setSimulatorSpeed,
    stepRandomOrder,
    stepRandomSupply,
    stepTimeForward,
    setSimulatorOpen,
    isLoadingSkeleton,
    setIsLoadingSkeleton,
  } = useApp();

  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (popoverRef.current?.contains(target)) return;
      if (target.closest('[data-simulator-trigger]')) return;
      setSimulatorOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSimulatorOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setSimulatorOpen]);

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-[46px] z-40 w-[330px] sm:w-[440px] bg-surface-card border border-border-subtle rounded-xl shadow-xl p-lg flex flex-col gap-md"
    >
      <header className="pb-sm border-b border-border-subtle flex items-center justify-between">
        <span className="text-[15px] font-semibold text-foreground-primary">Симулятор событий</span>
        <span
          className={`px-sm py-xs rounded-sm text-[12px] font-medium ${
            simulatorRunning
              ? 'bg-status-fresh-bg text-status-fresh'
              : 'bg-surface-muted text-foreground-secondary'
          }`}
        >
          {simulatorRunning ? 'Запущен' : 'Пауза'}
        </span>
      </header>

      <div className="flex flex-wrap items-center gap-sm">
        <button
          type="button"
          onClick={toggleSimulator}
          className="touch-press inline-flex items-center gap-xs h-[36px] px-md rounded-lg bg-primary text-surface-card text-[13px] font-semibold cursor-pointer"
        >
          {simulatorRunning ? <IconPause size={14} /> : <IconPlay size={14} />}
          <span>{simulatorRunning ? 'Пауза' : 'Старт'}</span>
        </button>

        <div className="inline-flex items-center gap-xs p-1 rounded-lg bg-surface-muted border border-border-subtle">
          {([1, 10, 60] as const).map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setSimulatorSpeed(spd)}
              className={`h-[26px] px-sm rounded-md font-mono text-[12px] font-medium cursor-pointer ${
                simulatorSpeed === spd
                  ? 'bg-surface-card text-foreground-primary shadow-xs'
                  : 'text-foreground-secondary hover:text-foreground-primary'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-sm">
        <button
          type="button"
          onClick={stepRandomOrder}
          className="touch-press inline-flex items-center gap-xs h-[36px] px-md rounded-lg border border-border-subtle bg-surface-card text-[13px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
        >
          <IconPlus size={14} />
          <span>+1 случайный заказ</span>
        </button>
        <button
          type="button"
          onClick={stepRandomSupply}
          className="touch-press inline-flex items-center gap-xs h-[36px] px-md rounded-lg border border-border-subtle bg-surface-card text-[13px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
        >
          <IconPlus size={14} />
          <span>+1 поставка</span>
        </button>
        <button
          type="button"
          onClick={stepTimeForward}
          className="touch-press inline-flex items-center gap-xs h-[36px] px-md rounded-lg border border-border-subtle bg-surface-card text-[13px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
        >
          <IconClock size={14} />
          <span>+Шаг времени</span>
        </button>
      </div>

      <div className="pt-sm border-t border-border-subtle flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsLoadingSkeleton(!isLoadingSkeleton)}
          className="text-[12px] text-foreground-secondary hover:text-foreground-primary underline cursor-pointer"
        >
          {isLoadingSkeleton ? 'Скрыть скелетон' : 'Предпросмотр скелетона'}
        </button>
        <button
          type="button"
          onClick={() => setSimulatorOpen(false)}
          className="text-[12px] font-semibold text-primary cursor-pointer"
        >
          Закрыть
        </button>
      </div>
    </div>
  );
};
