import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatQty, useApp } from '../store/AppContext';
import { EmptyState } from '../components/modals/EmptyState';

export const SuppliesPage: React.FC = () => {
  const { products, batches, supplies, reorderSuggestions, openNewSupply } = useApp();
  const [expandedSupId, setExpandedSupId] = useState<string | null>(supplies[0]?.id ?? null);
  const didAutoExpandRef = useRef(Boolean(supplies[0]?.id));

  useEffect(() => {
    if (!didAutoExpandRef.current && supplies.length > 0) {
      didAutoExpandRef.current = true;
      setExpandedSupId(supplies[0].id);
    }
  }, [supplies]);

  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);

  return (
    <div className="flex flex-col gap-xl min-w-0">
      {/* Recommended Supplies */}
      <section className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
        <header className="flex flex-wrap items-center justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h2 className="text-[18px] font-semibold text-foreground-primary">Рекомендуемые поставки</h2>
            <p className="text-[13px] text-foreground-secondary">
              Ингредиенты ниже минимального порога или близкие к стоп-листу
            </p>
          </div>
          {reorderSuggestions.length > 0 && (
            <button
              type="button"
              onClick={() =>
                openNewSupply(
                  reorderSuggestions.map((r) => ({
                    productId: r.product.id,
                    quantity: r.recommendedQty,
                    shelfLifeHours: r.product.defaultShelfLifeHours,
                  }))
                )
              }
              className="inline-flex items-center justify-center h-[40px] px-lg rounded-lg bg-primary text-surface-card text-[14px] font-semibold hover:opacity-90 cursor-pointer"
            >
              Сформировать поставку по рекомендациям
            </button>
          )}
        </header>

        {reorderSuggestions.length === 0 ? (
          <EmptyState
            title="Дозаказ не требуется"
            description="Все ингредиенты выше минимального неснижаемого остатка"
          />
        ) : (
          <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
            <div className="w-full overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse min-w-[600px]">
              <thead className="bg-surface-muted border-b border-border-subtle">
                <tr>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Ингредиент</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Текущий остаток</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Минимум (порог)</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Рекомендуемый дозаказ</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Приоритет</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {reorderSuggestions.map((r) => (
                  <tr key={r.product.id}>
                    <td className="py-sm px-md text-[14px] font-semibold text-foreground-primary">
                      {r.product.name}
                    </td>
                    <td
                      className={`py-sm px-md font-mono text-[13px] font-medium tabular-nums whitespace-nowrap ${
                        r.priority === 'CRITICAL' ? 'text-status-critical' : 'text-status-expiring'
                      }`}
                    >
                      {formatQty(r.availableQty, r.product.unit)}
                    </td>
                    <td className="py-sm px-md font-mono text-[13px] text-foreground-secondary tabular-nums whitespace-nowrap">
                      {formatQty(r.product.minStockThreshold, r.product.unit)}
                    </td>
                    <td className="py-sm px-md font-mono text-[13px] font-medium text-foreground-primary tabular-nums whitespace-nowrap">
                      +{formatQty(r.recommendedQty, r.product.unit)}
                    </td>
                    <td className="py-sm px-md whitespace-nowrap">
                      <span
                        className={`inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm text-[12px] font-medium ${
                          r.priority === 'CRITICAL'
                            ? 'bg-status-critical-bg text-status-critical'
                            : 'bg-status-expiring-bg text-status-expiring'
                        }`}
                      >
                        {r.label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Supply History */}
      <section className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
        <header className="flex flex-col gap-xs">
          <h2 className="text-[18px] font-semibold text-foreground-primary">История поставок</h2>
          <p className="text-[13px] text-foreground-secondary">
            Клик по поставке раскрывает зарегистрированные партии и их текущие остатки
          </p>
        </header>

        <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
          <div className="w-full overflow-x-auto table-scroll">
            <table className="w-full text-left border-collapse min-w-[580px]">
            <thead className="bg-surface-muted border-b border-border-subtle">
              <tr>
                <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">№ поставки</th>
                <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Дата/время</th>
                <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Поставщик</th>
                <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Позиций</th>
                <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Партии</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {supplies.map((s) => {
                const isExp = expandedSupId === s.id;
                return (
                  <React.Fragment key={s.id}>
                    <tr
                      onClick={() => setExpandedSupId(isExp ? null : s.id)}
                      className={`cursor-pointer hover:bg-surface-muted/60 ${isExp ? 'bg-surface-muted' : ''}`}
                    >
                      <td className="py-sm px-md font-mono text-[13px] font-medium text-foreground-primary tabular-nums whitespace-nowrap">
                        {s.supplyNumber}
                      </td>
                      <td className="py-sm px-md font-mono text-[12px] text-foreground-secondary tabular-nums whitespace-nowrap">
                        {new Date(s.receivedAt).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-sm px-md text-[14px] text-foreground-primary">{s.supplierName}</td>
                      <td className="py-sm px-md font-mono text-[13px] text-foreground-primary tabular-nums whitespace-nowrap">
                        {s.batchIds.length}
                      </td>
                      <td className="py-sm px-md text-[13px] font-medium text-primary whitespace-nowrap">
                        {isExp ? 'Свернуть' : 'Раскрыть партии'}
                      </td>
                    </tr>

                    {isExp && (
                      <tr className="bg-background-canvas">
                        <td colSpan={5} className="px-xl py-md">
                          <div className="flex flex-wrap items-center gap-md">
                            {s.batchIds.map((bid) => {
                              const b = batchMap.get(bid);
                              if (!b) return null;
                              const prod = prodMap.get(b.productId);
                              const unit = prod?.unit ?? 'g';
                              return (
                                <span
                                  key={bid}
                                  className="font-mono text-[12px] text-foreground-primary bg-surface-card border border-border-subtle px-sm py-xs rounded-sm tabular-nums"
                                >
                                  {b.code ?? b.id} · {prod?.name}: {b.remainingQty.toLocaleString('ru-RU')}/
                                  {formatQty(b.initialQty, unit)}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      </section>
    </div>
  );
};
