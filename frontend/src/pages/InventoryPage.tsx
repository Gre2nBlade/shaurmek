import React, { useEffect, useMemo, useRef, useState } from 'react';
import { USE_MOCKS } from '../api/client';
import {
  formatFreshnessLabel,
  formatQty,
  formatRemaining,
  getBatchFreshness,
  useApp,
} from '../store/AppContext';
import { CustomSelect } from '../components/ui/CustomSelect';
import type { FreshnessLevel, MovementType, ProductCategory } from '../types/inventory';

const CATEGORY_LABELS: Record<'ALL' | ProductCategory, string> = {
  ALL: 'Все',
  MEAT: 'Мясо',
  VEGETABLES: 'Овощи',
  SAUCES: 'Соусы',
  BAKERY: 'Выпечка',
  ADDONS: 'Добавки',
};

export const InventoryPage: React.FC = () => {
  const { isManager, nowMs, products, batches, movements, inventorySummary, openWriteOff } = useApp();
  const [tab, setTab] = useState<'summary' | 'batches' | 'ledger'>('summary');
  const [catFilter, setCatFilter] = useState<'ALL' | ProductCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NORMAL' | 'LOW' | 'EXPIRING' | 'OUT'>('ALL');
  const [search, setSearch] = useState('');
  const [expandedProdId, setExpandedProdId] = useState<string | null>(USE_MOCKS ? 'p-chicken' : null);
  const didAutoExpandRef = useRef(false);

  useEffect(() => {
    if (!didAutoExpandRef.current && products.length > 0 && !USE_MOCKS) {
      didAutoExpandRef.current = true;
      setExpandedProdId(products[0].id);
    }
  }, [products]);
  const [batchFilter, setBatchFilter] = useState<'ALL' | FreshnessLevel>('ALL');
  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | MovementType>('ALL');

  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const filteredSummary = useMemo(() => {
    return inventorySummary.filter((s) => {
      if (catFilter !== 'ALL' && s.product.category !== catFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (search.trim() && !s.product.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [inventorySummary, catFilter, statusFilter, search]);

  const sortedBatches = useMemo(() => {
    return batches
      .map((b) => {
        const prod = prodMap.get(b.productId);
        const freshness = getBatchFreshness(b, prod, nowMs);
        const remMs = new Date(b.expiresAt).getTime() - nowMs;
        return { batch: b, product: prod, freshness, remMs };
      })
      .filter((item) => {
        if (batchFilter === 'ALL') return true;
        if (batchFilter === 'EXPIRED') return item.freshness === 'EXPIRED' || item.freshness === 'DEPLETED';
        return item.freshness === batchFilter;
      })
      .sort((a, b) => new Date(a.batch.expiresAt).getTime() - new Date(b.batch.expiresAt).getTime());
  }, [batches, prodMap, nowMs, batchFilter]);

  const filteredMovements = useMemo(() => {
    return movements.filter((m) => (ledgerFilter === 'ALL' ? true : m.movementType === ledgerFilter));
  }, [movements, ledgerFilter]);

  return (
    <div className="flex flex-col gap-xl min-w-0">
      {/* 3 Tabs */}
      <div
        role="tablist"
        aria-label="Разделы склада"
        className="inline-flex flex-nowrap items-center gap-xs p-xs bg-surface-muted border border-border-subtle rounded-lg w-fit max-w-full overflow-x-auto"
      >
        <button
          role="tab"
          aria-selected={tab === 'summary'}
          onClick={() => setTab('summary')}
          className={`whitespace-nowrap shrink-0 px-sm sm:px-md py-sm rounded-md text-[13px] sm:text-[14px] font-semibold cursor-pointer ${
            tab === 'summary'
              ? 'bg-surface-card text-foreground-primary border border-border-subtle'
              : 'text-foreground-secondary hover:text-foreground-primary'
          }`}
        >
          Остатки (Сводка)
        </button>
        <button
          role="tab"
          aria-selected={tab === 'batches'}
          onClick={() => setTab('batches')}
          className={`whitespace-nowrap shrink-0 px-sm sm:px-md py-sm rounded-md text-[13px] sm:text-[14px] font-semibold cursor-pointer ${
            tab === 'batches'
              ? 'bg-surface-card text-foreground-primary border border-border-subtle'
              : 'text-foreground-secondary hover:text-foreground-primary'
          }`}
        >
          Партии
        </button>
        <button
          role="tab"
          aria-selected={tab === 'ledger'}
          onClick={() => setTab('ledger')}
          className={`whitespace-nowrap shrink-0 px-sm sm:px-md py-sm rounded-md text-[13px] sm:text-[14px] font-semibold cursor-pointer ${
            tab === 'ledger'
              ? 'bg-surface-card text-foreground-primary border border-border-subtle'
              : 'text-foreground-secondary hover:text-foreground-primary'
          }`}
        >
          Журнал движений
        </button>
      </div>

      {/* TAB 1: Summary */}
      {tab === 'summary' && (
        <section className="flex flex-col gap-lg min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div className="flex flex-wrap items-center gap-sm">
              {(['ALL', 'MEAT', 'VEGETABLES', 'SAUCES', 'BAKERY', 'ADDONS'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`h-[36px] px-md rounded-lg text-[13px] font-semibold cursor-pointer ${
                    catFilter === cat
                      ? 'bg-primary text-surface-card'
                      : 'bg-surface-card border border-border-subtle text-foreground-primary hover:bg-surface-muted'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            <div className="flex flex-nowrap items-center gap-sm w-full sm:w-auto">
              <CustomSelect
                ariaLabel="Фильтр по статусу"
                value={statusFilter}
                options={[
                  { value: 'ALL', label: 'Все статусы' },
                  { value: 'NORMAL', label: 'В норме' },
                  { value: 'LOW', label: 'Мало' },
                  { value: 'EXPIRING', label: 'Истекает' },
                  { value: 'OUT', label: 'Нет' },
                ]}
                onChange={(v) => setStatusFilter(v as typeof statusFilter)}
                className="w-[144px] sm:w-[165px] shrink-0"
              />
              <input
                type="search"
                placeholder="Поиск продукта..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-[40px] flex-1 min-w-0 sm:flex-none sm:w-[220px] px-md rounded-md bg-surface-card border border-border-strong text-[14px] text-foreground-primary focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
            <div className="w-full overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead className="bg-surface-muted border-b border-border-subtle">
                  <tr>
                    <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Продукт</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Категория</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Доступно (годно)</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Скоро истекает</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Просрочено</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Партий</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Ближайший срок</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filteredSummary.map((s) => {
                  const isExp = expandedProdId === s.product.id;
                  return (
                    <React.Fragment key={s.product.id}>
                      <tr
                        onClick={() => setExpandedProdId(isExp ? null : s.product.id)}
                        className={`cursor-pointer hover:bg-surface-muted/60 ${isExp ? 'bg-surface-muted' : ''}`}
                      >
                        <td className="py-sm px-md text-[14px] font-semibold text-foreground-primary">
                          {s.product.name}
                        </td>
                        <td className="py-sm px-md text-[13px] text-foreground-secondary">
                          {CATEGORY_LABELS[s.product.category]}
                        </td>
                        <td
                          className={`py-sm px-md font-mono text-[13px] font-medium tabular-nums whitespace-nowrap ${
                            s.availableQty <= 0 ? 'text-status-critical' : 'text-foreground-primary'
                          }`}
                        >
                          {formatQty(s.availableQty, s.product.unit)}
                        </td>
                        <td
                          className={`py-sm px-md font-mono text-[13px] font-medium tabular-nums whitespace-nowrap ${
                            s.expiringSoonQty > 0 ? 'text-status-critical' : 'text-foreground-muted'
                          }`}
                        >
                          {formatQty(s.expiringSoonQty, s.product.unit)}
                        </td>
                        <td className="py-sm px-md font-mono text-[13px] text-foreground-muted tabular-nums whitespace-nowrap">
                          {formatQty(s.expiredQty, s.product.unit)}
                        </td>
                        <td className="py-sm px-md font-mono text-[13px] text-foreground-primary tabular-nums whitespace-nowrap">
                          {s.activeBatchesCount}
                        </td>
                        <td className="py-sm px-md whitespace-nowrap">
                          {s.nearestRemainingMs === null ? (
                            <span className="inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm bg-status-critical-bg text-status-critical text-[12px] font-medium">
                              Нет на складе
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm font-mono text-[12px] font-medium tabular-nums ${
                                s.nearestRemainingMs <= 3.5 * 3600 * 1000
                                  ? 'bg-status-critical-bg text-status-critical'
                                  : s.nearestRemainingMs <= s.product.expiryWarningHours * 3600 * 1000
                                    ? 'bg-status-expiring-bg text-status-expiring'
                                    : 'bg-status-fresh-bg text-status-fresh'
                              }`}
                            >
                              {formatRemaining(s.nearestRemainingMs)}
                            </span>
                          )}
                        </td>
                      </tr>

                      {isExp && (
                        <tr className="bg-background-canvas">
                          <td colSpan={7} className="px-xl py-md">
                            <div className="flex flex-wrap items-center gap-md">
                              <span className="text-[12px] font-medium text-foreground-secondary">
                                Раскрытые партии:
                              </span>
                              {s.batches.length === 0 ? (
                                <span className="text-[12px] text-foreground-muted">Партий нет</span>
                              ) : (
                                s.batches.map((b) => {
                                  const lvl = getBatchFreshness(b, s.product, nowMs);
                                  const rem = new Date(b.expiresAt).getTime() - nowMs;
                                  return (
                                    <span
                                      key={b.id}
                                      className="font-mono text-[12px] text-foreground-primary bg-surface-card border border-border-subtle px-sm py-xs rounded-sm tabular-nums"
                                    >
                                      {b.code ?? b.id} · {formatQty(b.remainingQty, s.product.unit)} · {formatRemaining(rem)} ({formatFreshnessLabel(lvl)})
                                    </span>
                                  );
                                })
                              )}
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
      )}

      {/* TAB 2: Batches */}
      {tab === 'batches' && (
        <section className="flex flex-col gap-lg min-w-0">
          <div className="flex flex-wrap items-center gap-sm">
            {[
              { id: 'ALL', label: 'Все партии', cls: 'bg-primary text-surface-card' },
              { id: 'CRITICAL', label: 'Критично', cls: 'bg-status-critical-bg text-status-critical' },
              { id: 'EXPIRING_SOON', label: 'Истекает скоро', cls: 'bg-status-expiring-bg text-status-expiring' },
              { id: 'FRESH', label: 'Свежие', cls: 'bg-status-fresh-bg text-status-fresh' },
              { id: 'EXPIRED', label: 'Просрочено/Израсходовано', cls: 'bg-status-expired-bg text-status-expired' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setBatchFilter(chip.id as typeof batchFilter)}
                className={`h-[36px] px-md rounded-lg text-[13px] font-semibold cursor-pointer border ${
                  batchFilter === chip.id ? `${chip.cls} border-primary/40` : `${chip.cls} border-transparent opacity-80`
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
            <div className="w-full overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead className="bg-surface-muted border-b border-border-subtle">
                  <tr>
                    <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">ID партии</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Поставка</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Продукт</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Остаток/Изначально</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Годен до</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Осталось</th>
                  {isManager && (
                    <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Действие</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {sortedBatches.map(({ batch, product, freshness, remMs }) => {
                  const pct = Math.max(0, Math.min(100, Math.round((batch.remainingQty / batch.initialQty) * 100)));
                  const unit = product?.unit ?? 'g';
                  return (
                    <tr key={batch.id}>
                      <td className="py-sm px-md font-mono text-[13px] font-medium text-foreground-primary tabular-nums whitespace-nowrap">
                        {batch.code ?? batch.id}
                      </td>
                      <td className="py-sm px-md font-mono text-[12px] text-foreground-secondary tabular-nums whitespace-nowrap">
                        {batch.supplyNumber}
                      </td>
                      <td className="py-sm px-md text-[14px] text-foreground-primary">{product?.name}</td>
                      <td className="py-sm px-md font-mono text-[12px] text-foreground-primary tabular-nums whitespace-nowrap">
                        <div className="flex flex-col gap-xs">
                          <span>
                            {batch.remainingQty.toLocaleString('ru-RU')}/{formatQty(batch.initialQty, unit)}
                          </span>
                          <div className="w-28 h-1.5 rounded-full bg-border-subtle overflow-hidden">
                            <div
                              className={`h-full ${
                                freshness === 'CRITICAL'
                                  ? 'bg-status-critical'
                                  : freshness === 'EXPIRING_SOON'
                                    ? 'bg-status-expiring'
                                    : 'bg-status-fresh'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-sm px-md font-mono text-[12px] text-foreground-secondary tabular-nums whitespace-nowrap">
                        {new Date(batch.expiresAt).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-sm px-md whitespace-nowrap">
                        <span
                          className={`inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm font-mono text-[12px] font-medium tabular-nums ${
                            freshness === 'CRITICAL'
                              ? 'bg-status-critical-bg text-status-critical'
                              : freshness === 'EXPIRING_SOON'
                                ? 'bg-status-expiring-bg text-status-expiring'
                                : freshness === 'FRESH'
                                  ? 'bg-status-fresh-bg text-status-fresh'
                                  : 'bg-status-expired-bg text-status-expired'
                          }`}
                        >
                          {freshness === 'DEPLETED' ? 'Израсходована' : formatRemaining(remMs)}
                        </span>
                      </td>
                      {isManager && (
                        <td className="py-sm px-md">
                          <button
                            type="button"
                            disabled={batch.status !== 'ACTIVE' || batch.remainingQty <= 0}
                            onClick={() => openWriteOff(batch.id)}
                            className="h-[34px] px-md rounded-lg border border-border-subtle bg-surface-card text-[13px] font-semibold text-foreground-primary hover:bg-surface-muted disabled:opacity-40 cursor-pointer"
                          >
                            Списать
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: Movement Ledger */}
      {tab === 'ledger' && (
        <section className="flex flex-col gap-lg min-w-0">
          <div className="flex flex-wrap items-center gap-sm">
            {[
              { id: 'ALL', label: 'Все операции' },
              { id: 'SUPPLY_IN', label: 'Поставка +' },
              { id: 'ORDER_OUT', label: 'Заказ −' },
              { id: 'EXPIRY_WRITEOFF', label: 'Автосписание просрочки −' },
              { id: 'MANUAL_WRITEOFF', label: 'Ручное списание −' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setLedgerFilter(chip.id as typeof ledgerFilter)}
                className={`h-[36px] px-md rounded-lg text-[13px] font-semibold cursor-pointer ${
                  ledgerFilter === chip.id
                    ? 'bg-primary text-surface-card'
                    : 'bg-surface-card border border-border-subtle text-foreground-primary hover:bg-surface-muted'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
            <div className="w-full overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead className="bg-surface-muted border-b border-border-subtle">
                  <tr>
                    <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Дата/время</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Тип операции</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Продукт</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Партия</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Дельта</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Остаток после</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Основание</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filteredMovements.map((m) => {
                  const prod = prodMap.get(m.productId);
                  const unit = prod?.unit ?? 'g';
                  const isIn = m.direction === 'IN';
                  const label =
                    m.movementType === 'SUPPLY_IN'
                      ? 'Поставка +'
                      : m.movementType === 'ORDER_OUT'
                        ? 'Заказ −'
                        : m.movementType === 'EXPIRY_WRITEOFF'
                          ? 'Автосписание −'
                          : 'Ручное списание −';
                  return (
                    <tr key={m.id}>
                      <td className="py-sm px-md font-mono text-[12px] text-foreground-secondary tabular-nums whitespace-nowrap">
                        {new Date(m.createdAt).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-sm px-md whitespace-nowrap">
                        <span
                          className={`inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm text-[12px] font-medium ${
                            isIn
                              ? 'bg-status-fresh-bg text-status-fresh'
                              : m.movementType === 'ORDER_OUT'
                                ? 'bg-surface-muted text-foreground-primary'
                                : 'bg-status-critical-bg text-status-critical'
                          }`}
                        >
                          {label}
                        </span>
                      </td>
                      <td className="py-sm px-md text-[14px] text-foreground-primary">{prod?.name}</td>
                      <td className="py-sm px-md font-mono text-[12px] text-foreground-secondary tabular-nums whitespace-nowrap">
                        {m.batchCode ?? m.batchId}
                      </td>
                      <td
                        className={`py-sm px-md font-mono text-[13px] font-medium tabular-nums whitespace-nowrap ${
                          isIn ? 'text-status-fresh' : 'text-status-critical'
                        }`}
                      >
                        {isIn ? '+' : ''}
                        {formatQty(m.quantityDelta, unit)}
                      </td>
                      <td className="py-sm px-md font-mono text-[13px] text-foreground-primary tabular-nums whitespace-nowrap">
                        {formatQty(m.balanceAfterBatch, unit)}
                      </td>
                      <td className="py-sm px-md text-[13px] text-foreground-secondary">{m.reason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
