import React, { useEffect, useRef, useState } from 'react';
import { formatUnit, getNextSequenceNumber, useApp } from '../../store/AppContext';
import { useIsMobile, useSwipeDismiss } from '../../hooks/useSwipeDismiss';
import type { SupplyItemInput } from '../../types/inventory';
import { IconClose, IconPlus, IconTrash } from '../icons/AppIcons';
import { CustomSelect } from '../ui/CustomSelect';
import { NumberStepperInput } from '../ui/NumberStepperInput';

export const NewSupplyModal: React.FC = () => {
  const { newSupplyOpen, newSupplyPrefill, closeNewSupply, products, supplies, createSupply } = useApp();
  const [supplyNumber, setSupplyNumber] = useState('');
  const [supplierName, setSupplierName] = useState('ООО «ЭкоФуд»');
  const [rows, setRows] = useState<SupplyItemInput[]>([]);
  const scrollRef = useRef<HTMLFormElement>(null);
  const isMobile = useIsMobile();

  const { panelRef, backdropRef, animateClose, gestureHandlers } = useSwipeDismiss({
    open: newSupplyOpen,
    onClose: closeNewSupply,
    axis: 'down',
    edgeSheet: isMobile,
    enabled: newSupplyOpen && isMobile,
    scrollContainerRef: scrollRef,
  });

  useEffect(() => {
    if (!newSupplyOpen) return;
    setSupplyNumber(
      `#IN-${getNextSequenceNumber(
        supplies.map((s) => s.supplyNumber),
        220
      )}`
    );
    setSupplierName('ООО «ЭкоФуд»');
    if (newSupplyPrefill && newSupplyPrefill.length > 0) {
      setRows(newSupplyPrefill);
    } else {
      const first = products[0];
      setRows([
        {
          productId: first?.id || 'p-chicken',
          quantity: first?.minStockThreshold || 2000,
          shelfLifeHours: first?.defaultShelfLifeHours || 48,
        },
      ]);
    }
  }, [newSupplyOpen, newSupplyPrefill, products, supplies]);

  useEffect(() => {
    if (!newSupplyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') animateClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newSupplyOpen, animateClose]);

  if (!newSupplyOpen) return null;

  const handleAddRow = () => {
    const p = products[0];
    setRows((prev) => [
      ...prev,
      {
        productId: p?.id || 'p-chicken',
        quantity: p?.unit === 'pcs' ? 30 : 1000,
        shelfLifeHours: p?.defaultShelfLifeHours || 48,
      },
    ]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createSupply(supplyNumber, supplierName, rows);
    animateClose();
  };

  const productOptions = products.map((p) => ({
    value: p.id,
    label: `${p.name} (${formatUnit(p.unit)})`,
  }));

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
        aria-label="Новая поставка"
        onClick={(e) => e.stopPropagation()}
        style={isMobile ? { touchAction: 'pan-x' } : undefined}
        {...gestureHandlers}
        className="w-full sm:max-w-[700px] bg-surface-card border border-border-subtle rounded-t-2xl sm:rounded-xl pb-[48px] -mb-[48px] sm:pb-0 sm:mb-0 shadow-xl overflow-hidden max-h-[90vh] flex flex-col will-change-transform"
      >
        {/* Mobile Swipe Handle */}
        <div
          data-swipe-handle
          className="sm:hidden pt-sm pb-xs flex justify-center cursor-grab active:cursor-grabbing"
        >
          <div className="w-10 h-1 rounded-full bg-border-strong" />
        </div>

        <header
          data-swipe-handle
          className="px-xl py-md sm:py-lg border-b border-border-subtle flex items-center justify-between gap-md"
        >
          <div>
            <h2 className="text-[18px] leading-[24px] font-semibold text-foreground-primary">Новая поставка</h2>
            <p className="text-[13px] text-foreground-secondary">Регистрация партий с разным сроком годности</p>
          </div>
          <button
            type="button"
            onClick={animateClose}
            aria-label="Закрыть окно поставки"
            className="touch-press w-10 h-10 rounded-lg border border-border-subtle flex items-center justify-center text-foreground-secondary hover:bg-surface-muted cursor-pointer"
          >
            <IconClose size={18} />
          </button>
        </header>

        <form ref={scrollRef} onSubmit={handleSubmit} className="p-xl overflow-y-auto flex flex-col gap-lg">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <label className="flex flex-col gap-xs">
              <span className="text-[12px] font-medium text-foreground-secondary">Номер поставки</span>
              <input
                type="text"
                required
                value={supplyNumber}
                onChange={(e) => setSupplyNumber(e.target.value)}
                className="h-[40px] px-md rounded-md bg-surface-card border border-border-strong font-mono text-[14px] text-foreground-primary focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-xs">
              <span className="text-[12px] font-medium text-foreground-secondary">Поставщик</span>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="h-[40px] px-md rounded-md bg-surface-card border border-border-strong text-[14px] text-foreground-primary focus:outline-none focus:border-primary"
              />
            </label>
          </div>

          <div className="flex flex-col gap-sm">
            <span className="text-[12px] font-medium text-foreground-secondary">Поступившие продукты и срок хранения</span>
            {rows.map((row, idx) => {
              const prod = products.find((p) => p.id === row.productId);
              const unit = prod ? formatUnit(prod.unit) : 'г';
              return (
                <div key={idx} className="grid grid-cols-12 gap-sm items-center">
                  <div className="col-span-12 sm:col-span-5">
                    <CustomSelect
                      ariaLabel="Продукт поставки"
                      value={row.productId}
                      options={productOptions}
                      onChange={(nextId) => {
                        const nextP = products.find((p) => p.id === nextId);
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, productId: nextId, shelfLifeHours: nextP?.defaultShelfLifeHours || 48 }
                              : r
                          )
                        );
                      }}
                      className="w-full"
                    />
                  </div>

                  <div className="col-span-5 sm:col-span-3">
                    <NumberStepperInput
                      ariaLabel="Количество в поставке"
                      min={1}
                      step={prod?.unit === 'pcs' ? 5 : 100}
                      unit={unit}
                      required
                      value={row.quantity}
                      onChange={(val) =>
                        setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: val } : r)))
                      }
                      className="w-full"
                    />
                  </div>

                  <div className="col-span-5 sm:col-span-3">
                    <NumberStepperInput
                      ariaLabel="Срок хранения в часах"
                      min={1}
                      step={6}
                      unit="ч"
                      required
                      value={row.shelfLifeHours ?? 48}
                      onChange={(val) =>
                        setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, shelfLifeHours: val } : r)))
                      }
                      className="w-full"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={rows.length === 1}
                    onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Удалить строку"
                    className="touch-press col-span-2 sm:col-span-1 h-[40px] rounded-md border border-border-subtle flex items-center justify-center text-foreground-secondary hover:text-status-critical disabled:opacity-40 cursor-pointer"
                  >
                    <IconTrash size={16} />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={handleAddRow}
              className="touch-press w-fit inline-flex items-center gap-xs h-[36px] px-md rounded-lg bg-surface-muted border border-border-subtle text-[13px] font-medium text-foreground-primary hover:bg-border-subtle/40 cursor-pointer"
            >
              <IconPlus size={14} />
              <span>Добавить строку</span>
            </button>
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
              className="touch-press h-[40px] px-lg rounded-lg bg-primary text-surface-card text-[14px] font-semibold hover:opacity-90 cursor-pointer"
            >
              Провести поставку
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
};
