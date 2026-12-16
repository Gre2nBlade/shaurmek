import React, { useEffect, useState } from 'react';
import { formatQty, formatUnit, useApp } from '../../store/AppContext';
import { useIsMobile, useSwipeDismiss } from '../../hooks/useSwipeDismiss';
import { IconClose } from '../icons/AppIcons';
import { CustomSelect } from '../ui/CustomSelect';
import { NumberStepperInput } from '../ui/NumberStepperInput';

export const WriteOffModal: React.FC = () => {
  const { writeOffBatchId, closeWriteOff, batches, products, writeOffBatch } = useApp();
  const activeBatches = batches.filter((b) => b.status === 'ACTIVE' && b.remainingQty > 0);
  const [selectedId, setSelectedId] = useState<string>('');
  const [qty, setQty] = useState<number>(0);
  const [reason, setReason] = useState('Порча');
  const isMobile = useIsMobile();

  const { panelRef, backdropRef, animateClose, gestureHandlers } = useSwipeDismiss({
    open: Boolean(writeOffBatchId),
    onClose: closeWriteOff,
    axis: 'down',
    edgeSheet: isMobile,
    enabled: Boolean(writeOffBatchId) && isMobile,
  });

  useEffect(() => {
    if (!writeOffBatchId) return;
    const found = activeBatches.find((b) => b.id === writeOffBatchId) || activeBatches[0];
    if (found) {
      setSelectedId(found.id);
      setQty(Math.min(found.remainingQty, Math.round(found.remainingQty * 0.25) || found.remainingQty));
    }
    setReason('Порча');
  }, [writeOffBatchId]);

  useEffect(() => {
    if (!writeOffBatchId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') animateClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [writeOffBatchId, animateClose]);

  if (!writeOffBatchId) return null;

  const currentBatch = activeBatches.find((b) => b.id === selectedId) || activeBatches[0];
  const currentProd = products.find((p) => p.id === currentBatch?.productId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBatch || qty <= 0) return;
    writeOffBatch(currentBatch.id, qty, reason);
    animateClose();
  };

  const batchOptions = activeBatches.map((b) => {
    const p = products.find((pr) => pr.id === b.productId);
    return {
      value: b.id,
      label: `${b.code ?? b.id} · ${p?.name ?? b.productId}`,
      sublabel: `Остаток: ${formatQty(b.remainingQty, p?.unit ?? 'g')}`,
    };
  });

  return (
    <div
      ref={backdropRef}
      onClick={animateClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-lg"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Ручное списание партии"
        onClick={(e) => e.stopPropagation()}
        style={isMobile ? { touchAction: 'pan-x' } : undefined}
        {...gestureHandlers}
        className="w-full sm:max-w-[500px] bg-surface-card border border-border-subtle rounded-t-2xl sm:rounded-xl pb-[48px] -mb-[48px] sm:pb-0 sm:mb-0 shadow-xl overflow-hidden will-change-transform"
      >
        <div
          data-swipe-handle
          className="sm:hidden pt-sm pb-xs flex justify-center cursor-grab active:cursor-grabbing"
        >
          <div className="w-10 h-1 rounded-full bg-border-strong" />
        </div>

        <header
          data-swipe-handle
          className="px-xl py-md sm:py-lg border-b border-border-subtle flex items-center justify-between"
        >
          <h2 className="text-[18px] font-semibold text-foreground-primary">Ручное списание партии</h2>
          <button
            type="button"
            onClick={animateClose}
            aria-label="Закрыть окно списания"
            className="touch-press w-10 h-10 rounded-lg border border-border-subtle flex items-center justify-center text-foreground-secondary hover:bg-surface-muted cursor-pointer"
          >
            <IconClose size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="p-xl flex flex-col gap-md">
          <div className="flex flex-col gap-xs">
            <span className="text-[12px] font-medium text-foreground-secondary">Партия</span>
            <CustomSelect
              ariaLabel="Партия для списания"
              value={selectedId}
              options={batchOptions}
              onChange={(nextId) => {
                setSelectedId(nextId);
                const nextB = activeBatches.find((b) => b.id === nextId);
                if (nextB) setQty(nextB.remainingQty);
              }}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div className="flex flex-col gap-xs">
              <span className="text-[12px] font-medium text-foreground-secondary">Количество</span>
              <NumberStepperInput
                ariaLabel="Количество к списанию"
                min={1}
                max={currentBatch?.remainingQty}
                step={currentProd?.unit === 'pcs' ? 1 : 50}
                unit={currentProd ? formatUnit(currentProd.unit) : 'г'}
                required
                value={qty}
                onChange={setQty}
                className="w-full"
              />
            </div>

            <div className="flex flex-col gap-xs">
              <span className="text-[12px] font-medium text-foreground-secondary">Причина</span>
              <CustomSelect
                ariaLabel="Причина списания"
                value={reason}
                options={[
                  { value: 'Порча', label: 'Порча' },
                  { value: 'Брак', label: 'Брак' },
                  { value: 'Инвентаризация', label: 'Инвентаризация' },
                ]}
                onChange={setReason}
                className="w-full"
              />
            </div>
          </div>

          <footer className="pt-md border-t border-border-subtle flex items-center justify-end gap-sm">
            <button
              type="button"
              onClick={animateClose}
              className="touch-press h-[40px] px-lg rounded-lg border border-border-subtle bg-surface-card text-[14px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="touch-press h-[40px] px-lg rounded-lg bg-status-critical text-surface-card text-[14px] font-semibold hover:opacity-90 cursor-pointer"
            >
              Списать партию
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
};
