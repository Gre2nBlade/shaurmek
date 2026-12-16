import React, { useMemo, useState } from 'react';
import { USE_MOCKS } from '../api/client';
import { formatOrderStatus, formatRemaining, formatUnit, useApp } from '../store/AppContext';
import { IconAlert, IconFlame, IconOrders, IconSearch } from '../components/icons/AppIcons';
import type { OrderShortage } from '../types/inventory';

export const OrdersPage: React.FC = () => {
  const { dishAvailabilities, orders, inventorySummary, createOrder } = useApp();
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [filter, setFilter] = useState<'all' | 'available' | 'hot' | 'stoplist'>('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Record<string, number>>(
    USE_MOCKS
      ? {
          'd-classic': 2,
          'd-cheese': 3,
        }
      : {}
  );

  const summaryMap = useMemo(
    () => new Map(inventorySummary.map((s) => [s.product.id, s])),
    [inventorySummary]
  );

  const filteredDishes = useMemo(() => {
    return dishAvailabilities.filter((da) => {
      if (filter === 'available' && da.inStoplist) return false;
      if (filter === 'hot' && !da.isHot) return false;
      if (filter === 'stoplist' && !da.inStoplist) return false;
      if (search.trim() && !da.dish.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [dishAvailabilities, filter, search]);

  const cartEntries = useMemo(() => {
    return Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([dishId, quantity]) => {
        const da = dishAvailabilities.find((d) => d.dish.id === dishId);
        return da ? { da, quantity } : null;
      })
      .filter(Boolean) as { da: (typeof dishAvailabilities)[number]; quantity: number }[];
  }, [cart, dishAvailabilities]);

  const totalPrice = cartEntries.reduce((acc, c) => acc + c.da.dish.price * c.quantity, 0);
  const totalPositions = cartEntries.reduce((acc, c) => acc + c.quantity, 0);

  // Live shortage preview in cart
  const cartShortages = useMemo<OrderShortage[]>(() => {
    const req = new Map<string, number>();
    cartEntries.forEach(({ da, quantity }) => {
      da.dish.ingredients.forEach((ing) => {
        req.set(ing.productId, (req.get(ing.productId) || 0) + ing.quantity * quantity);
      });
    });
    const out: OrderShortage[] = [];
    req.forEach((requiredQty, productId) => {
      const sum = summaryMap.get(productId);
      const avail = sum?.availableQty ?? 0;
      if (avail < requiredQty) {
        out.push({
          productId,
          name: sum?.product.name ?? productId,
          unit: sum?.product.unit ?? 'g',
          requiredQty,
          availableQty: avail,
          shortageQty: requiredQty - avail,
        });
      }
    });
    return out;
  }, [cartEntries, summaryMap]);

  const updateCart = (dishId: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[dishId] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[dishId];
        return copy;
      }
      return { ...prev, [dishId]: next };
    });
  };

  const handleCheckout = async () => {
    if (cartEntries.length === 0) return;
    try {
      const res = await createOrder(cartEntries.map((c) => ({ dishId: c.da.dish.id, quantity: c.quantity })));
      if (res.ok) {
        setCart({});
      }
    } catch {
      // toast handled in context
    }
  };

  const counts = {
    all: dishAvailabilities.length,
    available: dishAvailabilities.filter((d) => !d.inStoplist).length,
    hot: dishAvailabilities.filter((d) => d.isHot).length,
    stoplist: dishAvailabilities.filter((d) => d.inStoplist).length,
  };

  return (
    <div className="flex flex-col gap-xl min-w-0">
      {/* Mode Switcher */}
      <div role="tablist" aria-label="Режимы кассы" className="inline-flex items-center gap-xs p-xs bg-surface-muted border border-border-subtle rounded-lg w-fit">
        <button
          role="tab"
          aria-selected={tab === 'new'}
          onClick={() => setTab('new')}
          className={`px-md py-sm rounded-md text-[14px] font-semibold cursor-pointer ${
            tab === 'new'
              ? 'bg-surface-card text-foreground-primary border border-border-subtle'
              : 'text-foreground-secondary hover:text-foreground-primary'
          }`}
        >
          Новый заказ
        </button>
        <button
          role="tab"
          aria-selected={tab === 'history'}
          onClick={() => setTab('history')}
          className={`px-md py-sm rounded-md text-[14px] font-semibold cursor-pointer ${
            tab === 'history'
              ? 'bg-surface-card text-foreground-primary border border-border-subtle'
              : 'text-foreground-secondary hover:text-foreground-primary'
          }`}
        >
          История заказов ({orders.length})
        </button>
      </div>

      {tab === 'new' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-xl items-start">
          {/* Dish Grid */}
          <div className="xl:col-span-8 min-w-0 flex flex-col gap-lg">
            <div className="flex flex-wrap items-center justify-between gap-md">
              <div className="flex flex-wrap items-center gap-sm">
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={`h-[36px] px-md rounded-lg text-[13px] font-semibold cursor-pointer ${
                    filter === 'all'
                      ? 'bg-primary text-surface-card'
                      : 'bg-surface-card border border-border-subtle text-foreground-primary hover:bg-surface-muted'
                  }`}
                >
                  Все ({counts.all})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('available')}
                  className={`h-[36px] px-md rounded-lg text-[13px] font-semibold cursor-pointer ${
                    filter === 'available'
                      ? 'bg-primary text-surface-card'
                      : 'bg-surface-card border border-border-subtle text-foreground-primary hover:bg-surface-muted'
                  }`}
                >
                  Доступные ({counts.available})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('hot')}
                  className={`h-[36px] px-md rounded-lg text-[13px] font-semibold cursor-pointer border transition-colors ${
                    filter === 'hot'
                      ? 'bg-status-expiring text-surface-card border-status-expiring'
                      : 'bg-status-expiring-bg text-status-expiring border-status-expiring/40 hover:border-status-expiring/65'
                  }`}
                >
                  Горячие ({counts.hot})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('stoplist')}
                  className={`h-[36px] px-md rounded-lg text-[13px] font-semibold cursor-pointer ${
                    filter === 'stoplist'
                      ? 'bg-status-critical text-surface-card'
                      : 'bg-surface-card border border-border-subtle text-foreground-secondary hover:bg-surface-muted'
                  }`}
                >
                  Стоп-лист ({counts.stoplist})
                </button>
              </div>

              <div className="relative w-full sm:w-[240px]">
                <IconSearch size={16} className="absolute left-3 top-3 text-foreground-muted" />
                <input
                  type="search"
                  placeholder="Поиск блюда..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-[40px] pl-9 pr-md rounded-md bg-surface-card border border-border-subtle text-[14px] text-foreground-primary placeholder:text-foreground-muted focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg items-stretch">
              {filteredDishes.map((da) => {
                const topHot = da.hotReasons[0];
                return (
                  <article
                    key={da.dish.id}
                    className={`rounded-xl border overflow-hidden flex flex-col justify-between ${
                      da.inStoplist
                        ? 'bg-surface-muted border-border-subtle opacity-80'
                        : 'bg-surface-card border-border-subtle'
                    }`}
                  >
                    <div>
                      <div
                        className={`h-24 flex items-center justify-center border-b border-border-subtle ${
                          da.inStoplist
                            ? 'bg-border-subtle/50 text-foreground-muted'
                            : da.isHot
                              ? 'bg-status-expiring-bg/50 text-brand-amber'
                              : 'bg-surface-muted/70 text-foreground-secondary'
                        }`}
                      >
                        {da.isHot ? <IconFlame size={28} /> : <IconOrders size={28} />}
                      </div>

                      <div className="p-lg flex flex-col gap-sm">
                        <div className="flex items-start justify-between gap-sm">
                          <h3 className="text-[15px] leading-[20px] font-semibold text-foreground-primary">
                            {da.dish.name}
                          </h3>
                          <span className="font-mono text-[13px] font-medium text-foreground-primary tabular-nums shrink-0">
                            {da.dish.price} ₽
                          </span>
                        </div>

                        {da.inStoplist ? (
                          <span className="inline-flex items-center px-sm py-xs rounded-sm bg-status-critical-bg text-status-critical text-[12px] font-medium w-fit">
                            Стоп-лист · Нет: {da.missingIngredients[0]?.name || 'ингредиентов'}
                          </span>
                        ) : da.isHot && topHot ? (
                          <span className="inline-flex items-center px-sm py-xs rounded-sm bg-status-expiring-bg text-status-expiring text-[12px] font-medium w-fit">
                            Горячее · {topHot.productName.split(' ')[0]} {topHot.batchCode ?? topHot.batchId} (
                            {formatRemaining(topHot.remainingMs)})
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-sm py-xs rounded-sm bg-status-fresh-bg text-status-fresh text-[12px] font-medium w-fit">
                            В наличии
                          </span>
                        )}

                        <span
                          className={`font-mono text-[12px] tabular-nums ${
                            da.inStoplist
                              ? 'text-foreground-secondary'
                              : da.maxServings <= 3
                                ? 'text-status-expiring'
                                : 'text-status-fresh'
                          }`}
                        >
                          Можно приготовить: {da.maxServings} порц.
                        </span>
                      </div>
                    </div>

                    <footer className="px-lg pb-lg">
                      <button
                        type="button"
                        disabled={da.inStoplist}
                        onClick={() => updateCart(da.dish.id, 1)}
                        className={`w-full h-[42px] rounded-lg text-[14px] font-semibold transition-opacity ${
                          da.inStoplist
                            ? 'bg-surface-card border border-border-subtle text-foreground-secondary cursor-not-allowed'
                            : 'bg-primary text-surface-card hover:opacity-90 cursor-pointer'
                        }`}
                      >
                        {da.inStoplist ? 'Недоступно' : 'Добавить в заказ'}
                      </button>
                    </footer>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Order Cart */}
          <aside className="xl:col-span-4 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-xl flex flex-col gap-lg xl:sticky xl:top-[84px]">
            <header className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-foreground-primary">Корзина заказа</h2>
              <span className="font-mono text-[12px] text-foreground-secondary tabular-nums">
                {totalPositions} поз.
              </span>
            </header>

            {cartEntries.length === 0 ? (
              <p className="text-[13px] text-foreground-secondary py-md">
                Выберите блюда из меню слева для оформления заказа.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-border-subtle">
                {cartEntries.map(({ da, quantity }) => (
                  <div key={da.dish.id} className="py-md first:pt-0 last:pb-0 flex items-center justify-between gap-sm">
                    <div className="flex flex-col min-w-0">
                      <span className="text-[14px] font-semibold text-foreground-primary truncate">
                        {da.dish.name}
                      </span>
                      <span className="font-mono text-[12px] text-foreground-secondary tabular-nums">
                        {da.dish.price} ₽ × {quantity}
                      </span>
                    </div>
                    <div className="flex items-center gap-sm shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCart(da.dish.id, -1)}
                        className="w-9 h-9 rounded-lg border border-border-subtle bg-surface-muted text-foreground-primary font-mono cursor-pointer"
                      >
                        −
                      </button>
                      <span className="font-mono text-[14px] text-foreground-primary tabular-nums w-5 text-center">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCart(da.dish.id, 1)}
                        className="w-9 h-9 rounded-lg border border-border-subtle bg-surface-muted text-foreground-primary font-mono cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {cartShortages.length > 0 && (
              <div
                role="alert"
                className="p-md rounded-lg bg-status-critical-bg border border-status-critical flex flex-col gap-xs"
              >
                <div className="flex items-center gap-sm text-status-critical">
                  <IconAlert size={16} />
                  <span className="text-[14px] font-semibold">Отказ: не хватает ингредиентов</span>
                </div>
                {cartShortages.map((s) => (
                  <p key={s.productId} className="text-[13px] text-foreground-primary">
                    {s.name}: требуется <span className="font-mono">{s.requiredQty} {formatUnit(s.unit)}</span>, на складе{' '}
                    <span className="font-mono">{s.availableQty} {formatUnit(s.unit)}</span> (не хватает{' '}
                    <span className="font-mono">{s.shortageQty} {formatUnit(s.unit)}</span>).
                  </p>
                ))}
              </div>
            )}

            <div className="pt-md border-t border-border-subtle flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <span className="text-[14px] text-foreground-secondary">Итого к оплате</span>
                <span className="text-[22px] font-semibold text-foreground-primary tabular-nums">
                  {totalPrice.toLocaleString('ru-RU')} ₽
                </span>
              </div>
              <button
                type="button"
                disabled={cartEntries.length === 0}
                onClick={handleCheckout}
                className="w-full h-[44px] rounded-lg bg-primary text-surface-card text-[15px] font-semibold hover:opacity-90 disabled:opacity-45 cursor-pointer"
              >
                Оформить заказ
              </button>
            </div>
          </aside>
        </div>
      ) : (
        /* Order History */
        <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
          <div className="w-full overflow-x-auto table-scroll">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead className="bg-surface-muted border-b border-border-subtle">
                <tr>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">№ заказа</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Время</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Сумма</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Статус</th>
                  <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Детализация ФЕФО/Причина</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-sm px-md font-mono text-[13px] font-medium text-foreground-primary tabular-nums whitespace-nowrap">
                      {o.orderNumber}
                    </td>
                    <td className="py-sm px-md font-mono text-[12px] text-foreground-secondary tabular-nums whitespace-nowrap">
                      {new Date(o.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-sm px-md font-mono text-[13px] text-foreground-primary tabular-nums whitespace-nowrap">
                      {o.totalPrice} ₽
                    </td>
                    <td className="py-sm px-md whitespace-nowrap">
                      <span
                        className={`inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm text-[12px] font-medium ${
                          o.status === 'COMPLETED'
                            ? 'bg-status-fresh-bg text-status-fresh'
                            : 'bg-status-critical-bg text-status-critical'
                        }`}
                      >
                        {formatOrderStatus(o.status)}
                      </span>
                    </td>
                    <td
                      className={`py-sm px-md text-[13px] ${
                        o.status === 'REJECTED' ? 'text-status-critical' : 'font-mono text-foreground-secondary'
                      }`}
                    >
                      {o.deductionsSummary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
