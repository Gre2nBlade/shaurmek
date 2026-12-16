import { useCallback, useEffect, useRef, useState } from 'react';

export function useIsMobile(breakpoint = 640): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < breakpoint : false
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [breakpoint]);
  return isMobile;
}

interface UseSwipeDismissOptions {
  open: boolean;
  onClose: () => void;
  axis: 'down' | 'right';
  enabled?: boolean;
  /** True for full-width edge-attached bottom sheets (500ms iOS curve), false for floating/side drawers (220ms curve) */
  edgeSheet?: boolean;
  /** Threshold distance in px before dismissing (fallback: 35% of element size capped at 140px) */
  distanceThreshold?: number;
  /** Optional ref to scrollable inner container so downward swipe only starts when scrollTop === 0 */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  /** Ignore mouse pointers so swipe-to-dismiss only triggers for touch/pen */
  touchOnly?: boolean;
}

const SHEET_CURVE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const DRAWER_CURVE = 'cubic-bezier(0.165, 0.84, 0.44, 1)';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function useSwipeDismiss({
  open,
  onClose,
  axis,
  enabled = true,
  edgeSheet = true,
  distanceThreshold,
  scrollContainerRef,
  touchOnly = true,
}: UseSwipeDismissOptions) {
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  const dragState = useRef<{
    active: boolean;
    locked: 'axis' | 'scroll' | null;
    pointerId: number | null;
    startX: number;
    startY: number;
    baseOffset: number;
    currentOffset: number;
    lastTime: number;
    lastOffset: number;
    velocity: number;
  }>({
    active: false,
    locked: null,
    pointerId: null,
    startX: 0,
    startY: 0,
    baseOffset: 0,
    currentOffset: 0,
    lastTime: 0,
    lastOffset: 0,
    velocity: 0,
  });

  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const enterDuration = prefersReducedMotion() ? 100 : edgeSheet ? 440 : 220;
  const exitDuration = prefersReducedMotion() ? 100 : edgeSheet ? 240 : 190;
  const curve = edgeSheet ? SHEET_CURVE : DRAWER_CURVE;

  // Enter animation using CSS transitions (interruptible, never @keyframes)
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!panel) return;

    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (prefersReducedMotion()) {
      panel.style.transition = 'none';
      panel.style.transform = 'translate3d(0, 0, 0)';
      panel.style.opacity = '1';
      if (backdrop) {
        backdrop.style.transition = `opacity ${enterDuration}ms ease-out`;
        backdrop.style.opacity = '1';
      }
      return;
    }

    panel.style.transition = 'none';
    panel.style.transform = axis === 'down' ? 'translate3d(0, 100%, 0)' : 'translate3d(100%, 0, 0)';
    if (backdrop) {
      backdrop.style.transition = 'none';
      backdrop.style.opacity = '0';
    }

    const raf = requestAnimationFrame(() => {
      // Force layout read so initial transform commits before enabling transition
      panel.getBoundingClientRect();
      panel.style.transition = `transform ${enterDuration}ms ${curve}`;
      panel.style.transform = 'translate3d(0, 0, 0)';
      if (backdrop) {
        backdrop.style.transition = `opacity ${enterDuration}ms ${curve}`;
        backdrop.style.opacity = '1';
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [open, axis, curve, enterDuration]);

  const animateClose = useCallback(() => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!panel) {
      onCloseRef.current();
      return;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
    }

    if (prefersReducedMotion()) {
      panel.style.transition = `opacity ${exitDuration}ms ease-out`;
      panel.style.opacity = '0';
    } else {
      panel.style.transition = `transform ${exitDuration}ms ${curve}`;
      panel.style.transform = axis === 'down' ? 'translate3d(0, 100%, 0)' : 'translate3d(100%, 0, 0)';
    }
    if (backdrop) {
      backdrop.style.transition = `opacity ${exitDuration}ms ${curve}`;
      backdrop.style.opacity = '0';
    }

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, exitDuration);
  }, [axis, curve, exitDuration]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!enabled || e.button > 0) return;
      if (touchOnly && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement;
      const isHandle = Boolean(target.closest('[data-swipe-handle]'));

      if (
        !isHandle &&
        target.closest('button, a, input, textarea, select, [data-swipe-ignore], [role="listbox"]')
      ) {
        return;
      }

      if (!isHandle && axis === 'down' && scrollContainerRef?.current) {
        if (scrollContainerRef.current.scrollTop > 2) {
          return;
        }
      }

      const panel = panelRef.current;
      if (!panel) return;

      // Read live visual offset if interrupting an active transition
      let baseOffset = 0;
      try {
        const computed = window.getComputedStyle(panel).transform;
        if (computed && computed !== 'none') {
          const matrix = new DOMMatrix(computed);
          baseOffset = axis === 'down' ? matrix.m42 : matrix.m41;
        }
      } catch {
        baseOffset = 0;
      }

      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }

      dragState.current = {
        active: true,
        locked: isHandle ? 'axis' : null,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        baseOffset: Math.max(0, baseOffset),
        currentOffset: Math.max(0, baseOffset),
        lastTime: performance.now(),
        lastOffset: Math.max(0, baseOffset),
        velocity: 0,
      };
    },
    [axis, enabled, scrollContainerRef, touchOnly]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragState.current;
      if (!ds.active || ds.pointerId !== e.pointerId || ds.locked === 'scroll') return;

      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;

      if (!ds.locked) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        const matchesAxis =
          axis === 'down' ? Math.abs(dy) >= Math.abs(dx) : Math.abs(dx) > Math.abs(dy);
        if (!matchesAxis) {
          ds.locked = 'scroll';
          return;
        }
        if (axis === 'down' && dy < 0 && (!scrollContainerRef?.current || scrollContainerRef.current.scrollTop > 0)) {
          ds.locked = 'scroll';
          return;
        }
        ds.locked = 'axis';
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }

      const panel = panelRef.current;
      const backdrop = backdropRef.current;
      if (!panel) return;

      const rawAxisDelta = axis === 'down' ? dy : dx;
      const rawPos = ds.baseOffset + rawAxisDelta;
      // Progressive firm rubber-band resistance past the resting edge (caps cleanly at ~16px)
      const offset = rawPos < 0 ? -(1 - Math.exp(-Math.abs(rawPos) / 140)) * 16 : rawPos;

      const now = performance.now();
      const dt = Math.max(8, now - ds.lastTime);
      ds.velocity = ((offset - ds.lastOffset) / dt) * 1000;
      ds.lastTime = now;
      ds.lastOffset = offset;
      ds.currentOffset = offset;

      // Track phase: 1:1 direct DOM transform, zero transitions
      panel.style.transition = 'none';
      panel.style.transform =
        axis === 'down' ? `translate3d(0, ${offset}px, 0)` : `translate3d(${offset}px, 0, 0)`;

      if (backdrop) {
        const size = axis === 'down' ? panel.offsetHeight || 400 : panel.offsetWidth || 380;
        const progress = Math.min(1, Math.max(0, offset / (size * 0.85)));
        backdrop.style.transition = 'none';
        backdrop.style.opacity = String(1 - progress);
      }
    },
    [axis, scrollContainerRef]
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragState.current;
      if (!ds.active || ds.pointerId !== e.pointerId) return;
      const wasLockedAxis = ds.locked === 'axis';
      const offset = ds.currentOffset;
      const velocity = ds.velocity;
      ds.active = false;
      ds.locked = null;
      ds.pointerId = null;

      if (!wasLockedAxis) return;

      const panel = panelRef.current;
      const backdrop = backdropRef.current;
      if (!panel) return;

      const size = axis === 'down' ? panel.offsetHeight || 360 : panel.offsetWidth || 360;
      const threshold = distanceThreshold ?? Math.min(140, size * 0.34);
      const shouldDismiss = offset > threshold || (velocity > 480 && offset > 20);

      if (shouldDismiss) {
        animateClose();
      } else {
        // Release phase: fast snap back
        const snapDur = prefersReducedMotion() ? 90 : 300;
        panel.style.transition = `transform ${snapDur}ms ${SHEET_CURVE}`;
        panel.style.transform = 'translate3d(0, 0, 0)';
        if (backdrop) {
          backdrop.style.transition = `opacity ${snapDur}ms ${SHEET_CURVE}`;
          backdrop.style.opacity = '1';
        }
      }
    },
    [animateClose, axis, distanceThreshold]
  );

  return {
    panelRef,
    backdropRef,
    animateClose,
    gestureHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
