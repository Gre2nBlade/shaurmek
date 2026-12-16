import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconCheck, IconChevronDown } from '../icons/AppIcons';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  size?: 'sm' | 'md';
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Выберите...',
  size = 'md',
  className = '',
  disabled = false,
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 6;
    const estHeight = Math.min(260, options.length * 38 + 12);
    const spaceBelow = window.innerHeight - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const openUpward = spaceBelow < Math.min(200, estHeight) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(260, openUpward ? spaceAbove - 8 : spaceBelow - 8));
    const width = Math.max(rect.width, 180);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const top = openUpward ? Math.max(8, rect.top - gap - Math.min(estHeight, maxHeight)) : rect.bottom + gap;
    setCoords({ top, left, width, maxHeight });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const curIdx = options.findIndex((o) => o.value === value);
    setHighlightIdx(curIdx >= 0 ? curIdx : 0);
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIdx((i) => Math.min(options.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && highlightIdx >= 0 && options[highlightIdx]) {
        e.preventDefault();
        onChange(options[highlightIdx].value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleScrollResize = () => updatePosition();

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleScrollResize);
    window.addEventListener('scroll', handleScrollResize, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleScrollResize);
      window.removeEventListener('scroll', handleScrollResize, true);
    };
  }, [open, highlightIdx, options, onChange]);

  const heightCls = size === 'sm' ? 'h-[34px] px-sm text-[13px]' : 'h-[40px] px-md text-[14px]';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`inline-flex items-center justify-between gap-sm rounded-md bg-surface-card border transition-colors text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${heightCls} ${
          open
            ? 'border-primary ring-2 ring-primary/10'
            : 'border-border-strong hover:border-primary/50'
        } ${className}`}
      >
        <span className={`truncate ${selected ? 'text-foreground-primary font-medium' : 'text-foreground-muted'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <IconChevronDown
          size={size === 'sm' ? 14 : 16}
          className={`text-foreground-secondary transition-transform duration-150 ${open ? 'rotate-180 text-primary' : ''}`}
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
            }}
            className="z-[70] bg-surface-card border border-border-strong rounded-xl shadow-lg overflow-hidden"
          >
            <div
              id={listboxId}
              role="listbox"
              style={{ maxHeight: coords.maxHeight }}
              className="p-1 overflow-y-auto flex flex-col gap-0.5 select-scroll"
            >
              {options.length === 0 ? (
                <div className="px-md py-sm text-[13px] text-foreground-muted">Нет вариантов</div>
              ) : (
                options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightIdx;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                      className={`w-full px-sm py-2 rounded-lg text-left flex items-center justify-between gap-sm transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-surface-muted text-foreground-primary font-semibold'
                          : isHighlighted
                            ? 'bg-surface-muted/65 text-foreground-primary'
                            : 'text-foreground-primary hover:bg-surface-muted/60'
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="text-[13px] leading-[18px] truncate">{opt.label}</span>
                        {opt.sublabel && (
                          <span className="text-[11px] font-mono text-foreground-muted truncate tabular-nums">
                            {opt.sublabel}
                          </span>
                        )}
                      </div>
                      {isSelected && <IconCheck size={14} className="text-primary shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
