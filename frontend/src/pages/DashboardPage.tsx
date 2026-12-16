import React from 'react';
import { Link } from 'react-router-dom';
import {
  formatFreshnessLabel,
  formatQty,
  formatRemaining,
  getBatchFreshness,
  pluralizeRu,
  useApp,
} from '../store/AppContext';
import { EmptyState } from '../components/modals/EmptyState';

export const DashboardPage: React.FC = () => {
  const {
    isManager,
    nowMs,
    connectionMode,
    products,
    batches,
    movements,
    dishAvailabilities,
    hotOffers,
    reorderSuggestions,
    openNewSupply,
    createOrder,
  } = useApp();

  const availableDishesCount = dishAvailabilities.filter((d) => !d.inStoplist).length;
  const stoplistDishesCount = dishAvailabilities.filter((d) => d.inStoplist).length;

  const prodMap = new Map(products.map((p) => [p.id, p]));

  const expiringBatches = batches
    .map((b) => ({
      batch: b,
      product: prodMap.get(b.productId),
      freshness: getBatchFreshness(b, prodMap.get(b.productId), nowMs),
      remMs: new Date(b.expiresAt).getTime() - nowMs,
    }))
    .filter((item) => item.freshness === 'CRITICAL' || item.freshness === 'EXPIRING_SOON')
    .sort((a, b) => a.remMs - b.remMs);

  const soonCount = expiringBatches.filter((b) => b.freshness === 'EXPIRING_SOON').length;
  const critCount = expiringBatches.filter((b) => b.freshness === 'CRITICAL').length;

  const expiredBatchesToday = batches.filter((b) => b.status === 'EXPIRED');
  const writeoffMovsToday = movements.filter(
    (m) => m.movementType === 'EXPIRY_WRITEOFF' || m.movementType === 'MANUAL_WRITEOFF'
  );
  const writeoffUnitTotals: Record<'g' | 'ml' | 'pcs', number> = { g: 0, ml: 0, pcs: 0 };
  writeoffMovsToday.forEach((m) => {
    const unit = prodMap.get(m.productId)?.unit ?? 'g';
    writeoffUnitTotals[unit] += Math.abs(m.quantityDelta);
  });
  const writeoffParts = (['g', 'ml', 'pcs'] as const)
    .filter((u) => writeoffUnitTotals[u] > 0)
    .map((u) => formatQty(writeoffUnitTotals[u], u));

  const writeoffsCount = Math.max(expiredBatchesToday.length, writeoffMovsToday.length);

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <div className="flex flex-col gap-xl min-w-0">
      {/* 4 KPI Cards */}
      <section aria-label="Ключевые показатели смены" className="grid grid-cols-2 xl:grid-cols-4 gap-md lg:gap-lg">
        <article className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-md lg:p-lg flex flex-col justify-between gap-sm">
          <header className="flex flex-col items-start gap-xs xl:flex-row xl:items-center xl:justify-between">
            <h2 className="text-[13px] text-foreground-secondary">Блюда в меню</h2>
            <span className="px-sm py-xs rounded-sm bg-status-fresh-bg text-status-fresh text-[12px] font-medium whitespace-nowrap shrink-0">
              В работе
            </span>
          </header>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-sm">
            <span className="text-[24px] lg:text-[28px] leading-[32px] font-semibold text-foreground-primary tabular-nums">
              {availableDishesCount}/{stoplistDishesCount}
            </span>
            <span className="text-[12px] lg:text-[13px] text-foreground-muted">доступно/стоп-лист</span>
          </div>
        </article>

        <article className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-md lg:p-lg flex flex-col justify-between gap-sm">
          <header className="flex flex-col items-start gap-xs xl:flex-row xl:items-center xl:justify-between">
            <h2 className="text-[13px] text-foreground-secondary">Партии под риском</h2>
            <span className="px-sm py-xs rounded-sm bg-status-critical-bg text-status-critical text-[12px] font-medium whitespace-nowrap shrink-0">
              Критично
            </span>
          </header>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-sm">
            <span className="text-[24px] lg:text-[28px] leading-[32px] font-semibold text-foreground-primary tabular-nums">
              {soonCount + critCount}/{critCount}
            </span>
            <span className="text-[12px] lg:text-[13px] text-foreground-muted">скоро/критично</span>
          </div>
        </article>

        <article className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-md lg:p-lg flex flex-col justify-between gap-sm">
          <header className="flex flex-col items-start gap-xs xl:flex-row xl:items-center xl:justify-between">
            <h2 className="text-[13px] text-foreground-secondary">Списания</h2>
            <span className="px-sm py-xs rounded-sm bg-status-expired-bg text-status-expired text-[12px] font-medium whitespace-nowrap shrink-0">
              За смену
            </span>
          </header>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-sm">
            <span className="text-[24px] lg:text-[28px] leading-[32px] font-semibold text-foreground-primary tabular-nums">
              {writeoffParts[0] ?? '0 г'}
            </span>
            <span className="text-[12px] lg:text-[13px] text-foreground-muted">
              {writeoffParts.length > 1 ? `+ ${writeoffParts.slice(1).join(' · ')} · ` : ''}
              {writeoffsCount} {pluralizeRu(writeoffsCount, 'партия', 'партии', 'партий')}
            </span>
          </div>
        </article>

        <article className="min-w-0 bg-surface-card border border-border-subtle rounded-xl p-md lg:p-lg flex flex-col justify-between gap-sm">
          <header className="flex flex-col items-start gap-xs xl:flex-row xl:items-center xl:justify-between">
            <h2 className="text-[13px] text-foreground-secondary">Ниже мин. порога</h2>
            <span className="px-sm py-xs rounded-sm bg-status-expiring-bg text-status-expiring text-[12px] font-medium whitespace-nowrap shrink-0">
              Закупка
            </span>
          </header>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-sm">
            <span className="text-[24px] lg:text-[28px] leading-[32px] font-semibold text-foreground-primary tabular-nums">
              {reorderSuggestions.length}
            </span>
            <span className="text-[12px] lg:text-[13px] text-foreground-muted">
              {pluralizeRu(reorderSuggestions.length, 'ингредиент', 'ингредиента', 'ингредиентов')}
            </span>
          </div>
        </article>
      </section>

      {/* Main Grid: Hot Offers + Expiring Soon */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-xl items-start">
        <section className="xl:col-span-7 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <header className="flex items-center justify-between gap-md">
            <div className="flex flex-col gap-xs">
              <h2 className="text-[18px] leading-[24px] font-semibold text-foreground-primary">
                Горячие предложения
              </h2>
              <p className="text-[13px] text-foreground-secondary">
                Топ доступных блюд, которые нужно продать в первую очередь
              </p>
            </div>
            <Link to="/stoplist" className="text-[14px] font-semibold text-primary hover:underline shrink-0">
              Все предложения
            </Link>
          </header>

          {hotOffers.length === 0 ? (
            <EmptyState title="Горящих блюд нет" description="Все ингредиенты имеют достаточный запас свежести" />
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle">
              {hotOffers.slice(0, 4).map((item) => {
                const topReason = item.hotReasons[0];
                const isCrit = Boolean(topReason && topReason.remainingMs < 3.5 * 3600 * 1000);
                return (
                  <div
                    key={item.dish.id}
                    className="py-md first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-md"
                  >
                    <div className="flex flex-col gap-xs min-w-0">
                      <div className="flex items-center gap-sm flex-wrap">
                        <span className="text-[15px] font-semibold text-foreground-primary">{item.dish.name}</span>
                        <span
                          className={`px-sm py-xs rounded-sm font-mono text-[12px] font-medium tabular-nums ${
                            isCrit
                              ? 'bg-status-critical-bg text-status-critical'
                              : 'bg-status-expiring-bg text-status-expiring'
                          }`}
                        >
                          {item.hotScore} {pluralizeRu(item.hotScore, 'балл', 'балла', 'баллов')}
                        </span>
                      </div>
                      {topReason && (
                        <p className="text-[13px] text-foreground-secondary">
                          {topReason.productName} {topReason.batchCode ?? topReason.batchId} истекает через{' '}
                          {formatRemaining(topReason.remainingMs)} · осталось{' '}
                          {formatQty(topReason.atRiskQty, topReason.unit)}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => createOrder([{ dishId: item.dish.id, quantity: 1 }])}
                      className={`touch-press shrink-0 inline-flex items-center justify-center h-[40px] px-md rounded-lg text-[14px] font-semibold transition-opacity cursor-pointer ${
                        isCrit
                          ? 'bg-primary text-surface-card hover:opacity-90'
                          : 'bg-surface-card border border-border-strong text-foreground-primary hover:bg-surface-muted'
                      }`}
                    >
                      В заказ · {item.dish.price} ₽
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Expiring Soon */}
        <section className="xl:col-span-5 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <header className="flex items-center justify-between gap-md">
            <div className="flex flex-col gap-xs">
              <h2 className="text-[18px] leading-[24px] font-semibold text-foreground-primary">
                Истекают в ближайшее время
              </h2>
              <p className="text-[13px] text-foreground-secondary">Горящие партии по очереди ФЕФО</p>
            </div>
            <Link to="/inventory" className="text-[14px] font-semibold text-primary hover:underline shrink-0">
              Склад
            </Link>
          </header>

          {expiringBatches.length === 0 ? (
            <EmptyState title="Просрочек и рисков нет" description="Все партии имеют запас срока годности" />
          ) : (
            <div className="flex flex-col gap-md">
              {expiringBatches.slice(0, 4).map(({ batch, product, freshness, remMs }) => {
                const isCrit = freshness === 'CRITICAL';
                const pct = Math.max(8, Math.min(100, Math.round((batch.remainingQty / batch.initialQty) * 100)));
                return (
                  <div
                    key={batch.id}
                    className="p-md rounded-lg bg-surface-muted border border-border-subtle flex flex-col gap-sm"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <div className="flex items-center gap-sm min-w-0">
                        <span className="font-mono text-[13px] font-medium text-foreground-primary tabular-nums">
                          {batch.code ?? batch.id}
                        </span>
                        <span className="text-[14px] font-semibold text-foreground-primary truncate">
                          {product?.name}
                        </span>
                      </div>
                      <span
                        className={`px-sm py-xs rounded-sm font-mono text-[12px] font-medium tabular-nums shrink-0 ${
                          isCrit
                            ? 'bg-status-critical-bg text-status-critical'
                            : 'bg-status-expiring-bg text-status-expiring'
                        }`}
                      >
                        {formatRemaining(remMs)}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-border-subtle overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isCrit ? 'bg-status-critical' : 'bg-status-expiring'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[12px] text-foreground-secondary tabular-nums">
                        Остаток: {formatQty(batch.remainingQty, product?.unit ?? 'g')}/
                        {formatQty(batch.initialQty, product?.unit ?? 'g')}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          isCrit ? 'text-status-critical' : 'text-status-expiring'
                        }`}
                      >
                        {formatFreshnessLabel(freshness)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Grid: Need Reorder + Live Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-xl items-start">
        <section className="xl:col-span-6 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <header className="flex items-center justify-between gap-md flex-wrap">
            <div className="flex flex-col gap-xs">
              <h2 className="text-[18px] leading-[24px] font-semibold text-foreground-primary">
                Нужно дозаказать
              </h2>
              <p className="text-[13px] text-foreground-secondary">Ингредиенты ниже минимального порога</p>
            </div>
            {isManager && (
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
                className="inline-flex items-center justify-center h-[40px] px-md rounded-lg bg-primary text-surface-card text-[14px] font-semibold hover:opacity-90 cursor-pointer"
              >
                Создать поставку
              </button>
            )}
          </header>

          {reorderSuggestions.length === 0 ? (
            <EmptyState title="Дефицита нет" description="Все ингредиенты выше минимального порога" />
          ) : (
            <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
              <div className="w-full overflow-x-auto table-scroll">
                <table className="w-full text-left border-collapse min-w-[420px]">
                  <thead className="bg-surface-muted border-b border-border-subtle">
                    <tr>
                      <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Ингредиент</th>
                      <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Остаток</th>
                      <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Порог</th>
                      <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Статус</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {reorderSuggestions.slice(0, 5).map((r) => (
                      <tr key={r.product.id}>
                        <td className="py-sm px-md text-[14px] text-foreground-primary">{r.product.name}</td>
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

        {/* Live Feed */}
        <section className="xl:col-span-6 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <header className="flex items-center justify-between gap-md">
            <div className="flex items-center gap-sm">
              <h2 className="text-[18px] leading-[24px] font-semibold text-foreground-primary">
                Лента событий
              </h2>
              <span
                className={`inline-flex items-center gap-xs px-sm py-xs rounded-full text-[12px] font-medium ${
                  connectionMode === 'demo'
                    ? 'bg-status-expiring-bg text-status-expiring'
                    : connectionMode === 'online'
                      ? 'bg-status-fresh-bg text-status-fresh'
                      : 'bg-status-critical-bg text-status-critical'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    connectionMode === 'demo'
                      ? 'bg-brand-amber'
                      : connectionMode === 'online'
                        ? 'bg-status-fresh'
                        : 'bg-status-critical'
                  }`}
                />
                {connectionMode === 'demo' ? 'Демо' : connectionMode === 'online' ? 'Онлайн' : 'Офлайн'}
              </span>
            </div>
            <Link to="/inventory" className="text-[14px] font-semibold text-primary hover:underline">
              Журнал
            </Link>
          </header>

          <div className="flex flex-col divide-y divide-border-subtle">
            {movements.slice(0, 5).map((m) => {
              const prod = prodMap.get(m.productId);
              const isIn = m.direction === 'IN';
              const isExp = m.movementType === 'EXPIRY_WRITEOFF' || m.movementType === 'MANUAL_WRITEOFF';
              const tagLabel =
                m.movementType === 'SUPPLY_IN'
                  ? 'Поставка +'
                  : m.movementType === 'ORDER_OUT'
                    ? 'Заказ −'
                    : m.movementType === 'EXPIRY_WRITEOFF'
                      ? 'Автосписание −'
                      : 'Списание −';
              const tagCls = isIn
                ? 'bg-status-fresh-bg text-status-fresh'
                : isExp
                  ? 'bg-status-critical-bg text-status-critical'
                  : 'bg-surface-muted text-foreground-primary';

              return (
                <div key={m.id} className="py-sm first:pt-0 last:pb-0 flex items-center justify-between gap-md">
                  <div className="flex items-center gap-md min-w-0">
                    <span className={`px-sm py-xs rounded-sm text-[12px] font-medium shrink-0 ${tagCls}`}>
                      {tagLabel}
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[14px] text-foreground-primary truncate">{m.reason}</span>
                      <span className="text-[12px] text-foreground-secondary truncate">
                        {prod?.name} · {m.batchCode ?? m.batchId} ({isIn ? '+' : ''}
                        {formatQty(m.quantityDelta, prod?.unit ?? 'g')})
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-[12px] text-foreground-muted tabular-nums shrink-0">
                    {formatTime(m.createdAt)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
