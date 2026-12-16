import React from 'react';
import { formatQty, formatRemaining, formatUnit, pluralizeRu, useApp } from '../store/AppContext';
import { EmptyState } from '../components/modals/EmptyState';

export const StoplistPage: React.FC = () => {
  const { isManager, dishAvailabilities, hotOffers, products, createOrder, openNewSupply } = useApp();

  const stoplist = dishAvailabilities.filter((d) => d.inStoplist);
  const onTheEdge = dishAvailabilities
    .filter((d) => !d.inStoplist && d.maxServings <= 3)
    .sort((a, b) => a.maxServings - b.maxServings);

  return (
    <div className="flex flex-col gap-xl">
      {/* Section 1: Hot Offers Full Breakdown */}
      <section className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
        <header className="flex flex-col gap-xs">
          <h2 className="text-[18px] font-semibold text-foreground-primary">
            Горячие предложения (полный приоритет ФЕФО)
          </h2>
          <p className="text-[13px] text-foreground-secondary">
            Отсортировано по скорингу риска: какие блюда и с каких партий нужно продать в первую очередь
          </p>
        </header>

        {hotOffers.length === 0 ? (
          <EmptyState
            title="Нет горящих предложений"
            description="Все доступные блюда используют свежие партии"
          />
        ) : (
          <div className="flex flex-col gap-md">
            {hotOffers.map((item) => {
              const isCrit = Boolean(item.hotReasons[0] && item.hotReasons[0].remainingMs < 3.5 * 3600 * 1000);
              return (
              <article
                key={item.dish.id}
                className="p-lg rounded-xl bg-surface-muted border border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-lg"
              >
                <div className="flex flex-col gap-sm flex-1 min-w-0">
                  <div className="flex items-center gap-sm flex-wrap">
                    <span className="text-[17px] font-semibold text-foreground-primary">{item.dish.name}</span>
                    <span
                      className={`px-sm py-xs rounded-sm font-mono text-[12px] font-medium tabular-nums ${
                        isCrit
                          ? 'bg-status-critical-bg text-status-critical'
                          : 'bg-status-expiring-bg text-status-expiring'
                      }`}
                    >
                      Приоритет: {item.hotScore}/100
                    </span>
                    <span className="px-sm py-xs rounded-sm bg-status-fresh-bg text-status-fresh font-mono text-[12px] font-medium tabular-nums">
                      Доступно: {item.maxServings} порц.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-sm">
                    {item.hotReasons.map((r) => (
                      <span
                        key={`${r.productId}-${r.batchId}`}
                        className="font-mono text-[12px] text-foreground-primary bg-surface-card border border-border-subtle px-sm py-xs rounded-sm tabular-nums"
                      >
                        {r.productName} {r.batchCode ?? r.batchId} · осталось {formatRemaining(r.remainingMs)} · под риском{' '}
                        {formatQty(r.atRiskQty, r.unit)} · расход {r.recipeQty} {formatUnit(r.unit)}/порц
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => createOrder([{ dishId: item.dish.id, quantity: 1 }])}
                  className="touch-press shrink-0 inline-flex items-center justify-center h-[42px] px-lg rounded-lg bg-primary text-surface-card text-[14px] font-semibold hover:opacity-90 cursor-pointer"
                >
                  В заказ · {item.dish.price} ₽
                </button>
              </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Active Stop-list + On the Edge */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-xl items-start">
        <section className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <header className="flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-xs min-w-0">
              <h2 className="text-[18px] font-semibold text-foreground-primary">Активный стоп-лист</h2>
              <p className="text-[13px] text-foreground-secondary">
                Блюда, которые нельзя приготовить прямо сейчас
              </p>
            </div>
            <span className="px-sm py-xs rounded-sm bg-status-critical-bg text-status-critical font-mono text-[12px] font-medium tabular-nums whitespace-nowrap shrink-0">
              {stoplist.length} {pluralizeRu(stoplist.length, 'блюдо', 'блюда', 'блюд')}
            </span>
          </header>

          {stoplist.length === 0 ? (
            <EmptyState title="Стоп-лист пуст" description="Все позиции меню доступны к продаже" />
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle">
              {stoplist.map((item) => (
                <div key={item.dish.id} className="py-md first:pt-0 last:pb-0 flex items-center justify-between gap-md">
                  <div className="flex flex-col gap-xs min-w-0">
                    <span className="text-[15px] font-semibold text-foreground-primary">{item.dish.name}</span>
                    <span className="text-[13px] text-status-critical">
                      Дефицит:{' '}
                      {item.missingIngredients
                        .map((m) => `${m.name} (${m.availableQty}/${m.requiredQty} ${formatUnit(m.unit)})`)
                        .join(', ')}
                    </span>
                  </div>
                  {isManager && (
                    <button
                      type="button"
                      onClick={() =>
                        openNewSupply(
                          item.missingIngredients.map((m) => {
                            const prod = products.find((p) => p.id === m.productId);
                            return {
                              productId: m.productId,
                              quantity: prod ? prod.minStockThreshold * 2 : m.requiredQty * 20,
                              shelfLifeHours: prod?.defaultShelfLifeHours ?? 48,
                            };
                          })
                        )
                      }
                      className="shrink-0 h-[36px] px-md inline-flex items-center rounded-lg border border-border-subtle bg-surface-card text-[13px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
                    >
                      Дозаказать
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <header className="flex items-center justify-between gap-sm">
            <div className="flex flex-col gap-xs min-w-0">
              <h2 className="text-[18px] font-semibold text-foreground-primary">На грани стоп-листа</h2>
              <p className="text-[13px] text-foreground-secondary">
                Осталось на 1–3 порции, прогноз времени до исчерпания
              </p>
            </div>
            <span className="px-sm py-xs rounded-sm bg-status-expiring-bg text-status-expiring font-mono text-[12px] font-medium tabular-nums whitespace-nowrap shrink-0">
              {onTheEdge.length} {pluralizeRu(onTheEdge.length, 'блюдо', 'блюда', 'блюд')}
            </span>
          </header>

          {onTheEdge.length === 0 ? (
            <EmptyState
              title="Критичных позиций нет"
              description="У всех доступных блюд запас на 4+ порции"
            />
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle">
              {onTheEdge.map((item) => (
                <div key={item.dish.id} className="py-md first:pt-0 last:pb-0 flex items-center justify-between gap-md">
                  <div className="flex flex-col gap-xs min-w-0">
                    <span className="text-[15px] font-semibold text-foreground-primary">{item.dish.name}</span>
                    {item.limitingIngredient && (
                      <span className="text-[13px] text-foreground-secondary">
                        Ограничитель: {item.limitingIngredient.name} (
                        {formatQty(item.limitingIngredient.availableQty, item.limitingIngredient.unit)} · хватит на{' '}
                        {item.maxServings} порц.)
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 px-sm py-xs rounded-sm bg-status-expiring-bg text-status-expiring font-mono text-[12px] font-medium tabular-nums">
                    ~{item.maxServings * 25}м до стопа
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
