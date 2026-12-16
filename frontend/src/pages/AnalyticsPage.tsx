import React, { useEffect, useMemo, useRef, useState } from 'react';
import { USE_MOCKS, apiClient } from '../api/client';
import { EmptyState } from '../components/modals/EmptyState';
import { formatQty, formatRemaining, formatUnit, pluralizeRu, useApp } from '../store/AppContext';
import type {
  AnalyticsPeriod,
  LiveForecastOut,
  LiveShortageAnalytics,
  LiveWriteOffAnalytics,
} from '../types/inventory';

interface BarPoint {
  day: string;
  expiredGrams: number;
  manualGrams: number;
}

const MOCK_PERIOD_DATA: Record<AnalyticsPeriod, BarPoint[]> = {
  shift: [
    { day: '09–11', expiredGrams: 180, manualGrams: 80 },
    { day: '11–13', expiredGrams: 320, manualGrams: 120 },
    { day: '13–15', expiredGrams: 610, manualGrams: 190 },
    { day: '15–17', expiredGrams: 290, manualGrams: 110 },
    { day: '17–19', expiredGrams: 450, manualGrams: 160 },
    { day: '19–21', expiredGrams: 360, manualGrams: 100 },
    { day: '21–23', expiredGrams: 220, manualGrams: 70 },
  ],
  day: [
    { day: 'Утро', expiredGrams: 420, manualGrams: 140 },
    { day: 'Ланч', expiredGrams: 740, manualGrams: 210 },
    { day: 'День', expiredGrams: 560, manualGrams: 160 },
    { day: 'Вечер', expiredGrams: 840, manualGrams: 250 },
    { day: 'Ночь', expiredGrams: 280, manualGrams: 90 },
    { day: 'Закр.', expiredGrams: 210, manualGrams: 80 },
    { day: 'Итог', expiredGrams: 490, manualGrams: 150 },
  ],
  week: [
    { day: 'Пн', expiredGrams: 640, manualGrams: 240 },
    { day: 'Вт', expiredGrams: 410, manualGrams: 160 },
    { day: 'Ср', expiredGrams: 980, manualGrams: 320 },
    { day: 'Чт', expiredGrams: 490, manualGrams: 200 },
    { day: 'Пт', expiredGrams: 1140, manualGrams: 260 },
    { day: 'Сб', expiredGrams: 560, manualGrams: 130 },
    { day: 'Вс', expiredGrams: 330, manualGrams: 150 },
  ],
  month: [
    { day: 'Нед 1', expiredGrams: 2450, manualGrams: 780 },
    { day: 'Нед 2', expiredGrams: 1920, manualGrams: 640 },
    { day: 'Нед 3', expiredGrams: 2980, manualGrams: 860 },
    { day: 'Нед 4', expiredGrams: 1680, manualGrams: 520 },
    { day: 'План 1', expiredGrams: 1250, manualGrams: 410 },
    { day: 'План 2', expiredGrams: 1120, manualGrams: 350 },
    { day: 'Тренд', expiredGrams: 940, manualGrams: 290 },
  ],
};

function formatGrams(val: number): string {
  return `${Math.round(val).toLocaleString('ru-RU')} г`;
}

export const AnalyticsPage: React.FC = () => {
  const { nowMs, inventorySummary, orders, batches, movements, products } = useApp();
  const [period, setPeriod] = useState<AnalyticsPeriod>('week');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);

  const [liveWriteOffs, setLiveWriteOffs] = useState<LiveWriteOffAnalytics | null>(null);
  const [liveShortages, setLiveShortages] = useState<LiveShortageAnalytics | null>(null);
  const [liveForecast, setLiveForecast] = useState<LiveForecastOut | null>(null);

  useEffect(() => {
    if (USE_MOCKS) return;
    let cancelled = false;
    Promise.all([
      apiClient.getAnalyticsWriteOffs(period),
      apiClient.getAnalyticsShortages(period),
      apiClient.getAnalyticsForecast(),
    ])
      .then(([wo, sh, fc]) => {
        if (cancelled) return;
        setLiveWriteOffs(wo);
        setLiveShortages(sh);
        setLiveForecast(fc);
      })
      .catch(() => {
        // Keep last valid snapshot if backend temporarily unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [period, movements.length, orders.length]);

  useEffect(() => {
    if (activeIdx === null) return;
    const handleOutside = (e: PointerEvent) => {
      if (chartContainerRef.current?.contains(e.target as Node)) return;
      setActiveIdx(null);
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [activeIdx]);

  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const topLosses = useMemo(() => {
    if (!USE_MOCKS && liveWriteOffs) {
      const rows = liveWriteOffs.topLosses.filter((l) => l.totalWrittenOffQty > 0).slice(0, 4);
      const maxQ = Math.max(1, ...rows.map((r) => r.totalWrittenOffQty));
      return rows.map((r) => ({
        id: r.productId,
        name: r.name,
        unit: r.unit,
        qty: r.totalWrittenOffQty,
        pct: Math.round((r.totalWrittenOffQty / maxQ) * 100),
      }));
    }

    const lossMap = new Map<string, number>();
    batches
      .filter((b) => b.status === 'EXPIRED')
      .forEach((b) => {
        lossMap.set(b.productId, (lossMap.get(b.productId) || 0) + (b.expiredQty ?? 0));
      });
    if ((lossMap.get('p-cilantro') ?? 0) < 1840) lossMap.set('p-cilantro', 1840);
    if (!lossMap.has('p-tomato')) lossMap.set('p-tomato', 1320);
    if (!lossMap.has('p-garlic-sauce')) lossMap.set('p-garlic-sauce', 920);

    const rows = [...lossMap.entries()]
      .map(([productId, qty]) => ({ product: prodMap.get(productId), qty }))
      .filter((r) => r.product)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 4);
    const maxQ = Math.max(1, ...rows.map((r) => r.qty));
    return rows.map((r) => ({
      id: r.product!.id,
      name: r.product!.name,
      unit: r.product!.unit,
      qty: r.qty,
      pct: Math.round((r.qty / maxQ) * 100),
    }));
  }, [batches, liveWriteOffs, prodMap]);

  const shortageRating = useMemo(() => {
    if (!USE_MOCKS && liveShortages) {
      return liveShortages.items
        .map((s) => ({
          name: s.name,
          rejects: s.rejections,
          stops: s.inDeficitNow ? 1 : 0,
        }))
        .slice(0, 5);
    }

    const base = new Map<string, { name: string; rejects: number; stops: number }>([
      ['p-lavash', { name: 'Лаваш армянский', rejects: 11, stops: 4 }],
      ['p-cheddar', { name: 'Сыр чеддер', rejects: 6, stops: 2 }],
      ['p-mushrooms', { name: 'Шампиньоны', rejects: 3, stops: 1 }],
    ]);
    orders
      .filter((o) => o.status === 'REJECTED' && o.shortages)
      .forEach((o) => {
        o.shortages?.forEach((s) => {
          const cur = base.get(s.productId) || { name: s.name, rejects: 0, stops: 1 };
          base.set(s.productId, { ...cur, rejects: cur.rejects + 1 });
        });
      });
    return [...base.values()].sort((a, b) => b.rejects - a.rejects).slice(0, 5);
  }, [liveShortages, orders]);

  const forecastRows = useMemo(() => {
    if (!USE_MOCKS && liveForecast) {
      return liveForecast.ingredients
        .filter((i) => i.consumptionPerHour > 0 || i.availableQty <= 0)
        .map((i) => ({
          id: i.productId,
          name: i.name,
          unit: i.unit,
          availableQty: i.availableQty,
          rate: i.consumptionPerHour,
          msLeft: i.hoursUntilStockout !== null ? i.hoursUntilStockout * 3600 * 1000 : null,
          limitedByExpiry: i.limitedByExpiry,
        }))
        .slice(0, 8);
    }

    const hourlyRates: Record<string, number> = {
      'p-bbq-sauce': 360,
      'p-cheddar': 320,
      'p-chicken': 1450,
      'p-pickles': 280,
      'p-tomato': 410,
      'p-garlic-sauce': 390,
    };
    return inventorySummary
      .filter((s) => s.availableQty > 0 && hourlyRates[s.product.id])
      .map((s) => {
        const rate = hourlyRates[s.product.id];
        const hoursLeft = s.availableQty / rate;
        const msLeft = hoursLeft * 3600 * 1000;
        return {
          id: s.product.id,
          name: s.product.name,
          unit: s.product.unit,
          availableQty: s.availableQty,
          rate,
          msLeft,
          limitedByExpiry: false,
        };
      })
      .sort((a, b) => (a.msLeft ?? Infinity) - (b.msLeft ?? Infinity));
  }, [inventorySummary, liveForecast]);

  const bars = useMemo<BarPoint[]>(() => {
    if (USE_MOCKS) return MOCK_PERIOD_DATA[period];

    const windowMs =
      period === 'shift'
        ? 12 * 3600 * 1000
        : period === 'day'
          ? 24 * 3600 * 1000
          : period === 'week'
            ? 7 * 24 * 3600 * 1000
            : 30 * 24 * 3600 * 1000;
    const bucketCount = 7;
    const bucketMs = windowMs / bucketCount;
    const startMs = nowMs - windowMs;

    const points: BarPoint[] = Array.from({ length: bucketCount }, (_, i) => {
      const bucketEnd = startMs + (i + 1) * bucketMs;
      const d = new Date(bucketEnd);
      const label =
        period === 'shift' || period === 'day'
          ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
          : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
      return { day: label, expiredGrams: 0, manualGrams: 0 };
    });

    movements.forEach((m) => {
      if (m.movementType !== 'EXPIRY_WRITEOFF' && m.movementType !== 'MANUAL_WRITEOFF') return;
      const ts = new Date(m.createdAt).getTime();
      if (ts < startMs) return;
      const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((ts - startMs) / bucketMs)));
      const qty = Math.abs(m.quantityDelta);
      if (m.movementType === 'EXPIRY_WRITEOFF') {
        points[idx].expiredGrams += qty;
      } else {
        points[idx].manualGrams += qty;
      }
    });

    return points;
  }, [movements, nowMs, period]);

  const rawMax = Math.max(100, ...bars.map((b) => b.expiredGrams + b.manualGrams));
  const stepUnit = rawMax > 2000 ? 500 : 200;
  const yMax = Math.ceil(rawMax / stepUnit) * stepUnit;
  const plotHeightPx = 164;

  const periodTotals = useMemo(() => {
    const expired = bars.reduce((acc, b) => acc + b.expiredGrams, 0);
    const manual = bars.reduce((acc, b) => acc + b.manualGrams, 0);
    return { expired, manual, total: expired + manual };
  }, [bars]);

  return (
    <div className="flex flex-col gap-xl min-w-0">
      {/* Period Selector */}
      <div className="inline-flex items-center gap-xs p-xs bg-surface-muted border border-border-subtle rounded-lg w-fit max-w-full overflow-x-auto">
        {(
          [
            { id: 'shift', label: 'Смена' },
            { id: 'day', label: 'День' },
            { id: 'week', label: 'Неделя' },
            { id: 'month', label: 'Месяц' },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setPeriod(p.id);
              setActiveIdx(null);
            }}
            className={`whitespace-nowrap px-md py-sm rounded-md text-[14px] cursor-pointer ${
              period === p.id
                ? 'bg-surface-card text-foreground-primary border border-border-subtle font-semibold'
                : 'text-foreground-secondary hover:text-foreground-primary font-normal'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Row 1: Write-offs Chart + Top Losses */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-xl items-stretch">
        <section className="xl:col-span-7 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <header className="flex flex-wrap items-start justify-between gap-sm">
            <div className="flex flex-col gap-xs">
              <h2 className="text-[18px] font-semibold text-foreground-primary">Динамика списаний</h2>
              <p className="text-[13px] text-foreground-secondary">
                Итого за период:{' '}
                <span className="font-mono font-semibold text-foreground-primary tabular-nums">
                  {formatGrams(periodTotals.total)}
                </span>{' '}
                (автоматическое {formatGrams(periodTotals.expired)} · ручное {formatGrams(periodTotals.manual)})
              </p>
            </div>
            <div className="flex items-center gap-md">
              <span className="inline-flex items-center gap-xs text-[12px] font-medium text-status-critical">
                <span className="w-2.5 h-2.5 rounded-sm bg-status-critical" />
                Автоматическое
              </span>
              <span className="inline-flex items-center gap-xs text-[12px] font-medium text-status-expiring">
                <span className="w-2.5 h-2.5 rounded-sm bg-status-expiring" />
                Ручное
              </span>
            </div>
          </header>

          <div ref={chartContainerRef} className="flex gap-sm items-stretch pt-sm">
            {/* Y-Axis Scale */}
            <div
              className="flex flex-col justify-between text-right font-mono text-[11px] text-foreground-muted tabular-nums shrink-0 pr-xs select-none"
              style={{ height: `${plotHeightPx}px` }}
            >
              <span>{formatGrams(yMax)}</span>
              <span>{formatGrams(Math.round(yMax / 2))}</span>
              <span>0 г</span>
            </div>

            {/* Bars Plot + Horizontal Gridlines */}
            <div className="relative flex-1 min-w-0">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 pointer-events-none flex flex-col justify-between"
                style={{ height: `${plotHeightPx}px` }}
              >
                <div className="border-t border-dashed border-border-subtle w-full" />
                <div className="border-t border-dashed border-border-subtle w-full" />
                <div className="border-t border-border-subtle w-full" />
              </div>

              <div
                className="relative grid grid-cols-7 gap-xs sm:gap-md items-end"
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') setActiveIdx(null);
                }}
              >
                {bars.map((b, idx) => {
                  const total = b.expiredGrams + b.manualGrams;
                  const expPx =
                    b.expiredGrams > 0
                      ? Math.max(4, Math.round((b.expiredGrams / yMax) * (plotHeightPx - 16)))
                      : 0;
                  const manPx =
                    b.manualGrams > 0
                      ? Math.max(4, Math.round((b.manualGrams / yMax) * (plotHeightPx - 16)))
                      : 0;
                  const isActive = activeIdx === idx;
                  const isDimmed = activeIdx !== null && !isActive;

                  const tooltipPosCls =
                    idx === 0
                      ? 'left-0'
                      : idx === bars.length - 1
                        ? 'right-0'
                        : 'left-1/2 -translate-x-1/2';

                  return (
                    <div key={`${b.day}-${idx}`} className="relative flex flex-col items-center">
                      {isActive && (
                        <div
                          role="tooltip"
                          className={`absolute bottom-[calc(100%+4px)] ${tooltipPosCls} z-20 min-w-[172px] p-sm rounded-lg bg-surface-card border border-border-strong shadow-lg flex flex-col gap-1 pointer-events-none`}
                        >
                          <div className="flex items-center justify-between gap-sm pb-1 border-b border-border-subtle">
                            <span className="text-[12px] font-semibold text-foreground-primary">{b.day}</span>
                            <span className="font-mono text-[12px] font-semibold text-foreground-primary tabular-nums">
                              {formatGrams(total)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-sm text-[11px]">
                            <span className="inline-flex items-center gap-1 text-status-critical">
                              <span className="w-2 h-2 rounded-xs bg-status-critical" />
                              Автоматическое
                            </span>
                            <span className="font-mono text-foreground-primary tabular-nums">
                              {formatGrams(b.expiredGrams)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-sm text-[11px]">
                            <span className="inline-flex items-center gap-1 text-status-expiring">
                              <span className="w-2 h-2 rounded-xs bg-status-expiring" />
                              Ручное
                            </span>
                            <span className="font-mono text-foreground-primary tabular-nums">
                              {formatGrams(b.manualGrams)}
                            </span>
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onPointerEnter={(e) => {
                          if (e.pointerType === 'mouse') setActiveIdx(idx);
                        }}
                        onFocus={(e) => {
                          if (e.currentTarget.matches(':focus-visible')) setActiveIdx(idx);
                        }}
                        onBlur={() => setActiveIdx(null)}
                        onClick={() => setActiveIdx((cur) => (cur === idx ? null : idx))}
                        aria-label={`${b.day}: всего ${formatGrams(total)}, автоматическое ${formatGrams(b.expiredGrams)}, ручное ${formatGrams(b.manualGrams)}`}
                        className={`w-full flex flex-col items-center justify-end px-1 transition-opacity cursor-pointer focus:outline-none ${
                          isDimmed ? 'opacity-50' : 'opacity-100'
                        }`}
                        style={{ height: `${plotHeightPx}px` }}
                      >
                        <span
                          className={`font-mono text-[10px] tabular-nums mb-1 transition-opacity ${
                            isActive
                              ? 'opacity-100 text-foreground-primary font-semibold'
                              : 'opacity-70 text-foreground-muted hidden sm:inline'
                          }`}
                        >
                          {Math.round(total)}
                        </span>
                        <div className="w-full max-w-[36px] flex flex-col gap-[3px] items-center">
                          {expPx > 0 && (
                            <div
                              className="w-full rounded-sm bg-status-critical transition-all duration-150"
                              style={{ height: `${expPx}px` }}
                            />
                          )}
                          {manPx > 0 && (
                            <div
                              className="w-full rounded-sm bg-status-expiring transition-all duration-150"
                              style={{ height: `${manPx}px` }}
                            />
                          )}
                          {expPx === 0 && manPx === 0 && (
                            <div className="w-full h-[3px] rounded-sm bg-border-subtle" />
                          )}
                        </div>
                      </button>

                      <span
                        className={`text-[11px] sm:text-[12px] pt-xs ${
                          isActive ? 'font-semibold text-foreground-primary' : 'font-medium text-foreground-secondary'
                        }`}
                      >
                        {b.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="xl:col-span-5 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <h2 className="text-[18px] font-semibold text-foreground-primary">Топ продуктов по потерям</h2>
          {topLosses.length === 0 ? (
            <EmptyState
              title="Потерь за период нет"
              description="Списания просрочки и порчи не зафиксированы"
            />
          ) : (
            <div className="flex flex-col gap-md">
              {topLosses.map((item, idx) => (
                <div key={item.id} className="flex flex-col gap-xs">
                  <div className="flex items-center justify-between gap-sm">
                    <span className="text-[14px] text-foreground-primary truncate">{item.name}</span>
                    <span
                      className={`font-mono text-[13px] font-medium tabular-nums whitespace-nowrap shrink-0 ${
                        idx === 0
                          ? 'text-status-critical'
                          : idx === 1
                            ? 'text-status-expiring'
                            : 'text-foreground-primary'
                      }`}
                    >
                      {formatQty(item.qty, item.unit)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-status-critical' : idx === 1 ? 'bg-status-expiring' : 'bg-primary'
                      }`}
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Deficit Rating + Exhaustion Forecast */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-xl items-start">
        <section className="xl:col-span-5 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <h2 className="text-[18px] font-semibold text-foreground-primary">
            Дефицитные ингредиенты (причина стопов)
          </h2>
          {shortageRating.length === 0 ? (
            <EmptyState title="Отказов по дефициту нет" description="Все заказы обеспечены ингредиентами" />
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle">
              {shortageRating.map((item, idx) => (
                <div key={item.name} className="py-sm first:pt-0 last:pb-0 flex items-center justify-between gap-sm">
                  <span className="text-[14px] text-foreground-primary">{item.name}</span>
                  <span
                    className={`font-mono text-[12px] font-medium tabular-nums whitespace-nowrap ${
                      idx === 0
                        ? 'text-status-critical'
                        : idx === 1
                          ? 'text-status-expiring'
                          : 'text-foreground-secondary'
                    }`}
                  >
                    {item.rejects} {pluralizeRu(item.rejects, 'отказ', 'отказа', 'отказов')}/{item.stops}{' '}
                    {pluralizeRu(item.stops, 'стоп', 'стопа', 'стопов')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-7 min-w-0 bg-surface-card border border-border-subtle rounded-xl p-lg lg:p-xl flex flex-col gap-lg">
          <h2 className="text-[18px] font-semibold text-foreground-primary">Прогноз исчерпания (до нуля)</h2>
          {forecastRows.length === 0 ? (
            <EmptyState title="Данных расхода ещё нет" description="Прогноз появится после первых заказов" />
          ) : (
            <div className="w-full max-w-full rounded-xl border border-border-subtle bg-surface-card overflow-hidden">
              <div className="w-full overflow-x-auto table-scroll">
                <table className="w-full text-left border-collapse min-w-[460px]">
                  <thead className="bg-surface-muted border-b border-border-subtle">
                    <tr>
                      <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Ингредиент</th>
                      <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Остаток</th>
                      <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Ср. расход/ч</th>
                      <th className="py-sm px-md text-[12px] font-medium text-foreground-secondary">Время до нуля</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {forecastRows.map((row) => {
                      const unit = formatUnit(row.unit);
                      const isCrit = row.msLeft !== null && row.msLeft < 3600 * 1000;
                      const isWarn = row.msLeft !== null && row.msLeft < 3 * 3600 * 1000;
                      return (
                        <tr key={row.id}>
                          <td className="py-sm px-md text-[14px] font-semibold text-foreground-primary">
                            {row.name}
                          </td>
                          <td className="py-sm px-md font-mono text-[13px] text-foreground-primary tabular-nums whitespace-nowrap">
                            {formatQty(row.availableQty, row.unit)}
                          </td>
                          <td className="py-sm px-md font-mono text-[13px] text-foreground-secondary tabular-nums whitespace-nowrap">
                            {row.rate.toLocaleString('ru-RU')} {unit}/ч
                          </td>
                          <td className="py-sm px-md whitespace-nowrap">
                            {row.msLeft === null ? (
                              <span className="inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm bg-surface-muted text-foreground-secondary font-mono text-[12px] font-medium">
                                Нет расхода
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center whitespace-nowrap px-sm py-xs rounded-sm font-mono text-[12px] font-medium tabular-nums ${
                                  isCrit
                                    ? 'bg-status-critical-bg text-status-critical'
                                    : isWarn
                                      ? 'bg-status-expiring-bg text-status-expiring'
                                      : 'bg-status-fresh-bg text-status-fresh'
                                }`}
                              >
                                ~{formatRemaining(row.msLeft)}
                                {row.limitedByExpiry ? ' (срок)' : ''}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
