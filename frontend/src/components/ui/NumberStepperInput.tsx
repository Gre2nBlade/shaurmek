import React, { useEffect, useRef, useState } from 'react';

interface NumberStepperInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  wheelStep?: number;
  unit?: string;
  size?: 'sm' | 'md';
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
  required?: boolean;
}

export const NumberStepperInput: React.FC<NumberStepperInputProps> = ({
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  wheelStep,
  unit,
  size = 'md',
  className = '',
  disabled = false,
  ariaLabel,
  required,
}) => {
  const [draft, setDraft] = useState<string>(String(value));
  const [isEditing, setIsEditing] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const latestRef = useRef({ value, min, max, step, wheelStep, onChange, disabled });
  latestRef.current = { value, min, max, step, wheelStep, onChange, disabled };

  useEffect(() => {
    if (!isEditing) {
      setDraft(String(value));
    }
  }, [value, isEditing]);

  const clampValue = (num: number, lo: number, hi: number) => {
    const rounded = Math.round(num * 100) / 100;
    return Math.min(hi, Math.max(lo, rounded));
  };

  const adjust = (delta: number) => {
    if (disabled) return;
    const next = clampValue(value + delta, min, max);
    onChange(next);
    setDraft(String(next));
  };

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      const cur = latestRef.current;
      if (cur.disabled || e.deltaY === 0) return;
      e.preventDefault();
      e.stopPropagation();
      const baseStep = cur.wheelStep ?? cur.step;
      const mult = e.shiftKey ? 5 : 1;
      const dir = e.deltaY < 0 ? 1 : -1;
      const next = clampValue(cur.value + dir * baseStep * mult, cur.min, cur.max);
      cur.onChange(next);
      setDraft(String(next));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(',', '.');
    if (raw !== '' && !/^-?\d*\.?\d*$/.test(raw)) return;
    setDraft(raw);
    if (raw === '' || raw === '-' || raw.endsWith('.')) return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onChange(clampValue(parsed, min, max));
    }
  };

  const handleBlur = () => {
    setIsEditing(false);
    const parsed = Number(draft.replace(',', '.'));
    if (!Number.isFinite(parsed) || draft.trim() === '') {
      setDraft(String(value));
      return;
    }
    const clamped = clampValue(parsed, min, max);
    onChange(clamped);
    setDraft(String(clamped));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      adjust(e.shiftKey ? step * 5 : step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      adjust(-(e.shiftKey ? step * 5 : step));
    }
  };

  const heightCls = size === 'sm' ? 'h-[34px]' : 'h-[40px]';
  const btnWidth = size === 'sm' ? 'w-7' : 'w-8';

  return (
    <div
      ref={wrapperRef}
      title="Можно менять кнопками −/+ или колёсиком мыши"
      className={`inline-flex items-center rounded-md bg-surface-card border border-border-strong focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 transition-colors overflow-hidden ${heightCls} ${
        disabled ? 'opacity-50 pointer-events-none' : ''
      } ${className}`}
    >
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || value <= min}
        onClick={() => adjust(-step)}
        aria-label="Уменьшить"
        className={`${btnWidth} h-full shrink-0 flex items-center justify-center bg-surface-muted/70 border-r border-border-subtle text-foreground-primary font-mono text-[14px] hover:bg-surface-muted active:bg-border-subtle/50 disabled:opacity-35 cursor-pointer select-none transition-colors`}
      >
        −
      </button>

      <div className="flex-1 min-w-0 h-full flex items-center px-sm gap-1">
        <input
          type="text"
          inputMode="decimal"
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          value={draft}
          onFocus={() => setIsEditing(true)}
          onBlur={handleBlur}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          className="w-full min-w-[28px] bg-transparent font-mono text-[13px] font-medium text-right text-foreground-primary tabular-nums focus:outline-none"
        />
        {unit && (
          <span className="font-mono text-[11px] text-foreground-muted shrink-0 select-none">
            {unit}
          </span>
        )}
      </div>

      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || value >= max}
        onClick={() => adjust(step)}
        aria-label="Увеличить"
        className={`${btnWidth} h-full shrink-0 flex items-center justify-center bg-surface-muted/70 border-l border-border-subtle text-foreground-primary font-mono text-[14px] hover:bg-surface-muted active:bg-border-subtle/50 disabled:opacity-35 cursor-pointer select-none transition-colors`}
      >
        +
      </button>
    </div>
  );
};
