import React, { useCallback, useEffect, useRef } from 'react';
import { useApp } from '../../store/AppContext';
import type { ToastItem } from '../../types/inventory';
import { IconClose } from '../icons/AppIcons';

const DISMISS_CURVE = 'cubic-bezier(0.165, 0.84, 0.44, 1)';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const SwipeableToast: React.FC<{
  toast: ToastItem;
  onDismiss: (id: string) => void;
}> = ({ toast, onDismiss }) => {
  const elRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const drag = useRef({
    active: false,
    pointerId: null as number | null,
    startX: 0,
    startY: 0,
    dx: 0,
    dy: 0,
    lastTime: 0,
    lastDx: 0,
    lastDy: 0,
    vx: 0,
    vy: 0,
  });

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (prefersReducedMotion()) return;
    el.style.transition = 'none';
    el.style.transform = 'translate3d(0, 14px, 0)';
    el.style.opacity = '0';
    const raf = requestAnimationFrame(() => {
      el.getBoundingClientRect();
      el.style.transition = `transform 220ms ${DISMISS_CURVE}, opacity 220ms ${DISMISS_CURVE}`;
      el.style.transform = 'translate3d(0, 0, 0)';
      el.style.opacity = '1';
    });
    return () => {
      cancelAnimationFrame(raf);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const flingOut = useCallback(
    (vx: number, vy: number, dx: number, dy: number) => {
      const el = elRef.current;
      if (!el) {
        onDismiss(toast.id);
        return;
      }
      const dur = prefersReducedMotion() ? 90 : 190;
      const dist = Math.hypot(dx, dy);
      let outX = 240;
      let outY = 0;

      if (dist > 4 || Math.hypot(vx, vy) > 20) {
        const refX = Math.abs(vx) > 60 ? vx : dx;
        const refY = Math.abs(vy) > 60 ? vy : dy;
        const mag = Math.max(1, Math.hypot(refX, refY));
        outX = (refX / mag) * 280;
        outY = (refY / mag) * 200;
      }

      el.style.transition = `transform ${dur}ms ${DISMISS_CURVE}, opacity ${dur}ms ${DISMISS_CURVE}`;
      el.style.transform = prefersReducedMotion()
        ? 'translate3d(0, 0, 0)'
        : `translate3d(${Math.round(outX)}px, ${Math.round(outY)}px, 0)`;
      el.style.opacity = '0';

      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        onDismiss(toast.id);
      }, dur);
    },
    [onDismiss, toast.id]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;

    drag.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      lastTime: performance.now(),
      lastDx: 0,
      lastDy: 0,
      vx: 0,
      vy: 0,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const el = elRef.current;
    if (!el) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const now = performance.now();
    const dt = Math.max(8, now - d.lastTime);
    d.vx = ((dx - d.lastDx) / dt) * 1000;
    d.vy = ((dy - d.lastDy) / dt) * 1000;
    d.lastTime = now;
    d.lastDx = dx;
    d.lastDy = dy;
    d.dx = dx;
    d.dy = dy;

    const dist = Math.hypot(dx, dy);
    const opacity = Math.max(0.15, 1 - dist / 160);

    el.style.transition = 'none';
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    el.style.opacity = String(opacity);
  };

  const finish = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    d.pointerId = null;

    const dist = Math.hypot(d.dx, d.dy);
    const speed = Math.hypot(d.vx, d.vy);
    if (dist > 65 || (speed > 420 && dist > 16)) {
      flingOut(d.vx, d.vy, d.dx, d.dy);
    } else if (elRef.current) {
      const snapDur = prefersReducedMotion() ? 80 : 260;
      elRef.current.style.transition = `transform ${snapDur}ms ${DISMISS_CURVE}, opacity ${snapDur}ms ${DISMISS_CURVE}`;
      elRef.current.style.transform = 'translate3d(0, 0, 0)';
      elRef.current.style.opacity = '1';
    }
  };

  const cls =
    toast.variant === 'success'
      ? 'bg-status-fresh-bg border-status-fresh text-status-fresh'
      : toast.variant === 'error'
        ? 'bg-status-critical-bg border-status-critical text-status-critical'
        : 'bg-status-expiring-bg border-status-expiring text-status-expiring';

  return (
    <div
      ref={elRef}
      role="status"
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      className={`px-md py-sm rounded-lg border shadow-md flex items-center justify-between gap-sm text-[13px] font-medium select-none will-change-transform cursor-grab active:cursor-grabbing ${cls}`}
    >
      <span>{toast.message}</span>
      <button
        type="button"
        onClick={() => flingOut(1, 0, 1, 0)}
        className="w-7 h-7 rounded-md inline-flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer shrink-0"
        aria-label="Закрыть уведомление"
      >
        <IconClose size={14} />
      </button>
    </div>
  );
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-[70px] lg:bottom-xl left-1/2 -translate-x-1/2 z-50 flex flex-col gap-sm max-w-[380px] w-[calc(100%-32px)]">
      {toasts.map((t) => (
        <SwipeableToast key={t.id} toast={t} onDismiss={dismissToast} />
      ))}
    </div>
  );
};
