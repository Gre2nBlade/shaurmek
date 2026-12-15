import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { USE_MOCKS, apiClient } from '../api/client';
import { createInitialSeed } from '../data/mockSeed';
import type {
  Batch,
  Dish,
  DishAvailability,
  ExpiryAlert,
  FreshnessLevel,
  HotOfferReason,
  InventoryMovement,
  InventorySummaryItem,
  Order,
  OrderItemInput,
  OrderShortage,
  Product,
  ReorderSuggestion,
  Supply,
  SupplyItemInput,
  ToastItem,
  Unit,
} from '../types/inventory';

export function pluralizeRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.floor(count));
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 19) return many;
  const mod10 = abs % 10;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function getNextSequenceNumber(codes: string[], fallbackStart: number): number {
  let maxNum = fallbackStart - 1;
  for (const code of codes) {
    const match = code.match(/(\d+)\s*$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return maxNum + 1;
}

export function formatUnit(unit: Unit): string {
  if (unit === 'g') return 'г';
  if (unit === 'ml') return 'мл';
  return 'шт';
}

export function formatQty(qty: number, unit: Unit): string {
  const rounded = Math.round(qty * 10) / 10;
  return `${rounded.toLocaleString('ru-RU')} ${formatUnit(unit)}`;
}

export function formatRemaining(ms: number): string {
  if (ms <= 0) return 'Истёк';
  const totalMin = Math.floor(ms / 60000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    return `${days}д ${remH}ч`;
  }
  if (hours > 0) return `${hours}ч ${String(mins).padStart(2, '0')}м`;
  return `${mins}м`;
}

export function getBatchFreshness(batch: Batch, product: Product | undefined, nowMs: number): FreshnessLevel {
  if (batch.status === 'EXPIRED') return 'EXPIRED';
  if (batch.status === 'DEPLETED' || batch.remainingQty <= 0) return 'DEPLETED';
  const remMs = new Date(batch.expiresAt).getTime() - nowMs;
  if (remMs <= 0) return 'EXPIRED';
  const warnHours = product?.expiryWarningHours ?? 6;
  const critHours = Math.min(3.5, Math.max(2, warnHours * 0.5));
  if (remMs <= critHours * 3600 * 1000) return 'CRITICAL';
  if (remMs <= warnHours * 3600 * 1000) return 'EXPIRING_SOON';
  return 'FRESH';
}

export function formatFreshnessLabel(level: FreshnessLevel): string {
  switch (level) {
    case 'CRITICAL':
      return 'Критично';
    case 'EXPIRING_SOON':
      return 'Истекает скоро';
    case 'FRESH':
      return 'Свежее';
    case 'EXPIRED':
      return 'Просрочено';
    case 'DEPLETED':
      return 'Израсходовано';
  }
}

export function formatAlertLevel(level: ExpiryAlert['level']): string {
  switch (level) {
    case 'CRITICAL':
      return 'Критично';
    case 'EXPIRED':
      return 'Просрочено';
    case 'WARNING':
      return 'Скоро истекает';
  }
}

export function formatOrderStatus(status: Order['status']): string {
  return status === 'COMPLETED' ? 'Выполнен' : 'Отклонён';
}

export interface ShiftPreset {
  id: 'full' | 'morning' | 'evening';
  label: string;
  hours: string;
}

export const SHIFT_PRESETS: ShiftPreset[] = [
  { id: 'full', label: 'Полная', hours: '09:00 – 23:00' },
  { id: 'morning', label: 'Утренняя', hours: '09:00 – 16:00' },
  { id: 'evening', label: 'Вечерняя', hours: '16:00 – 23:00' },
];

export type ConnectionMode = 'demo' | 'online' | 'offline';

interface AppContextValue {
  nowMs: number;
  connectionMode: ConnectionMode;
  activeShift: ShiftPreset;
  cycleShift: () => void;
  products: Product[];
  dishes: Dish[];
  batches: Batch[];
  supplies: Supply[];
  orders: Order[];
  movements: InventoryMovement[];
  alerts: ExpiryAlert[];
  inventorySummary: InventorySummaryItem[];
  dishAvailabilities: DishAvailability[];
  hotOffers: DishAvailability[];
  reorderSuggestions: ReorderSuggestion[];
  toasts: ToastItem[];
  isLoadingSkeleton: boolean;
  setIsLoadingSkeleton: (v: boolean) => void;
  // Overlays
  newSupplyOpen: boolean;
  newSupplyPrefill: SupplyItemInput[] | null;
  openNewSupply: (prefill?: SupplyItemInput[]) => void;
  closeNewSupply: () => void;
  writeOffBatchId: string | null;
  openWriteOff: (batchId?: string) => void;
  closeWriteOff: () => void;
  alertsOpen: boolean;
  setAlertsOpen: (v: boolean) => void;
  simulatorOpen: boolean;
  setSimulatorOpen: (v: boolean) => void;
  mobileMoreOpen: boolean;
  setMobileMoreOpen: (v: boolean) => void;
  // Simulator
  simulatorRunning: boolean;
  simulatorSpeed: 1 | 10 | 60;
  toggleSimulator: () => void;
  setSimulatorSpeed: (s: 1 | 10 | 60) => void;
  stepRandomOrder: () => void;
  stepRandomSupply: () => void;
  // Mutations
  createSupply: (supplyNumber: string, supplierName: string, items: SupplyItemInput[]) => void;
  createOrder: (items: OrderItemInput[]) => { ok: boolean; order: Order };
  writeOffBatch: (batchId: string, quantity: number, reason: string) => void;
  addProduct: (p: Omit<Product, 'id'>) => void;
  saveDish: (dish: Dish) => void;
  acknowledgeAlert: (id: string) => void;
  acknowledgeAllAlerts: () => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initial] = useState(() => createInitialSeed(Date.now()));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [products, setProducts] = useState<Product[]>(initial.products);
  const [dishes, setDishes] = useState<Dish[]>(initial.dishes);
  const [batches, setBatches] = useState<Batch[]>(initial.batches);
  const [supplies, setSupplies] = useState<Supply[]>(initial.supplies);
  const [orders, setOrders] = useState<Order[]>(initial.orders);
  const [movements, setMovements] = useState<InventoryMovement[]>(initial.movements);
  const [alerts, setAlerts] = useState<ExpiryAlert[]>(initial.alerts);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isLoadingSkeleton, setIsLoadingSkeleton] = useState(false);

  const [newSupplyOpen, setNewSupplyOpen] = useState(false);
  const [newSupplyPrefill, setNewSupplyPrefill] = useState<SupplyItemInput[] | null>(null);
  const [writeOffBatchId, setWriteOffBatchId] = useState<string | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const [simulatorRunning, setSimulatorRunning] = useState(true);
  const [simulatorSpeed, setSimulatorSpeed] = useState<1 | 10 | 60>(1);
  const [shiftIndex, setShiftIndex] = useState(0);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>(USE_MOCKS ? 'demo' : 'online');
  const prevAlertsOpenRef = useRef(false);

  const activeShift = SHIFT_PRESETS[shiftIndex];

  const pushToast = useCallback((variant: ToastItem['variant'], message: string) => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, variant, message }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const cycleShift = useCallback(() => {
    const next = (shiftIndex + 1) % SHIFT_PRESETS.length;
    const preset = SHIFT_PRESETS[next];
    setShiftIndex(next);
    pushToast('success', `Смена: ${preset.label} (${preset.hours})`);
  }, [shiftIndex, pushToast]);

  // Prune acknowledged alerts when drawer closes so next open starts clean
  useEffect(() => {
    if (prevAlertsOpenRef.current && !alertsOpen) {
      setAlerts((prev) => prev.filter((a) => !a.acknowledged));
    }
    prevAlertsOpenRef.current = alertsOpen;
  }, [alertsOpen]);

  // Track real SSE connection when not using mocks
  useEffect(() => {
    if (USE_MOCKS) {
      setConnectionMode('demo');
      return;
    }
    setConnectionMode('online');
    const unsub = apiClient.subscribeEvents(() => {
      setConnectionMode('online');
    });
    return unsub;
  }, []);

  // Optimized simulation clock: avoids unnecessary 1Hz full-tree re-renders in 1x mode
  useEffect(() => {
    if (!simulatorRunning) return;
    const intervalMs = simulatorSpeed === 1 ? 10000 : 2000;
    const stepMs = intervalMs * simulatorSpeed;
    const interval = setInterval(() => {
      setNowMs((prev) => prev + stepMs);
    }, intervalMs);
    return () => clearInterval(interval);
  }, [simulatorRunning, simulatorSpeed]);

  // Auto-writeoff expired active batches
  useEffect(() => {
    const expiredNow = batches.filter(
      (b) => b.status === 'ACTIVE' && b.remainingQty > 0 && new Date(b.expiresAt).getTime() <= nowMs
    );
    if (expiredNow.length === 0) return;

    const expiredIds = new Set(expiredNow.map((e) => e.id));
    const prodMap = new Map(products.map((p) => [p.id, p]));
    const newMovs: InventoryMovement[] = [];
    const newAlerts: ExpiryAlert[] = [];

    expiredNow.forEach((b) => {
      const prod = prodMap.get(b.productId);
      newMovs.push({
        id: `mov-exp-${Date.now()}-${b.id}`,
        movementType: 'EXPIRY_WRITEOFF',
        direction: 'OUT',
        productId: b.productId,
        batchId: b.id,
        quantityDelta: -b.remainingQty,
        balanceAfterBatch: 0,
        reason: 'Автосписание по истечении срока годности',
        createdAt: new Date(nowMs).toISOString(),
      });
      newAlerts.push({
        id: `al-exp-${Date.now()}-${b.id}`,
        batchId: b.id,
        productId: b.productId,
        level: 'EXPIRED',
        message: `${prod?.name ?? 'Продукт'} ${b.id} просрочена`,
        details: `Автосписание (-${formatQty(b.remainingQty, prod?.unit ?? 'g')})`,
        triggeredAt: new Date(nowMs).toISOString(),
        acknowledged: false,
      });
      pushToast(
        'warning',
        `Автосписание: ${prod?.name ?? 'Партия'} ${b.id} (-${formatQty(b.remainingQty, prod?.unit ?? 'g')})`
      );
    });

    setBatches((prev) =>
      prev.map((b) =>
        expiredIds.has(b.id)
          ? { ...b, expiredQty: b.remainingQty, remainingQty: 0, status: 'EXPIRED' }
          : b
      )
    );
    setMovements((m) => [...newMovs, ...m]);
    setAlerts((a) => [...newAlerts, ...a]);
  }, [batches, nowMs, products, pushToast]);

  const inventorySummary = useMemo<InventorySummaryItem[]>(() => {
    return products.map((product) => {
      const prodBatches = batches
        .filter((b) => b.productId === product.id)
        .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime());

      let availableQty = 0;
      let expiringSoonQty = 0;
      let expiredQty = 0;
      let activeBatchesCount = 0;
      let nearestExpiresAt: string | null = null;
      let nearestRemainingMs: number | null = null;

      for (const b of prodBatches) {
        const level = getBatchFreshness(b, product, nowMs);
        if (level === 'EXPIRED') {
          expiredQty += b.expiredQty ?? b.remainingQty;
        } else if (level !== 'DEPLETED') {
          availableQty += b.remainingQty;
          activeBatchesCount++;
          if (level === 'CRITICAL' || level === 'EXPIRING_SOON') {
            expiringSoonQty += b.remainingQty;
          }
          const remMs = new Date(b.expiresAt).getTime() - nowMs;
          if (nearestRemainingMs === null || remMs < nearestRemainingMs) {
            nearestRemainingMs = remMs;
            nearestExpiresAt = b.expiresAt;
          }
        }
      }

      let status: InventorySummaryItem['status'] = 'NORMAL';
      if (availableQty <= 0) status = 'OUT';
      else if (expiringSoonQty > 0) status = 'EXPIRING';
      else if (availableQty <= product.minStockThreshold) status = 'LOW';

      return {
        product,
        availableQty,
        expiringSoonQty,
        expiredQty,
        activeBatchesCount,
        nearestExpiresAt,
        nearestRemainingMs,
        status,
        batches: prodBatches,
      };
    });
  }, [products, batches, nowMs]);

  const dishAvailabilities = useMemo<DishAvailability[]>(() => {
    const summaryMap = new Map(inventorySummary.map((s) => [s.product.id, s]));
    // Count how many active dishes use each product
    const usageCount = new Map<string, number>();
    dishes.forEach((d) => {
      if (!d.isActive) return;
      d.ingredients.forEach((ing) => {
        usageCount.set(ing.productId, (usageCount.get(ing.productId) || 0) + 1);
      });
    });

    return dishes.map((dish) => {
      let maxServings = Infinity;
      const missingIngredients: OrderShortage[] = [];
      let limitingIngredient: DishAvailability['limitingIngredient'] = null;
      const hotReasons: HotOfferReason[] = [];
      let rawHotScore = 0;

      for (const ing of dish.ingredients) {
        const sum = summaryMap.get(ing.productId);
        const avail = sum?.availableQty ?? 0;
        const unit = sum?.product.unit ?? 'g';
        const name = sum?.product.name ?? ing.productId;
        const canMake = Math.floor(avail / ing.quantity);

        if (canMake < maxServings) {
          maxServings = canMake;
          limitingIngredient = { name, availableQty: avail, unit, maxServings: canMake };
        }
        if (canMake === 0) {
          missingIngredients.push({
            productId: ing.productId,
            name,
            unit,
            requiredQty: ing.quantity,
            availableQty: avail,
            shortageQty: Math.max(0, ing.quantity - avail),
          });
        }

        // Hot Offer scoring for expiring active batches
        if (sum) {
          const soonBatch = sum.batches.find((b) => {
            const lvl = getBatchFreshness(b, sum.product, nowMs);
            return lvl === 'CRITICAL' || lvl === 'EXPIRING_SOON';
          });
          if (soonBatch) {
            const remMs = Math.max(60000, new Date(soonBatch.expiresAt).getTime() - nowMs);
            const remHours = remMs / (3600 * 1000);
            const urgency = Math.max(10, 62 - remHours * 6.5);
            const exclusivity = 1 / Math.sqrt(Math.max(1, usageCount.get(ing.productId) || 1));
            const servingsInBatch = Math.min(30, soonBatch.remainingQty / ing.quantity);
            const utilizationBoost = Math.min(20, servingsInBatch * 0.6);
            rawHotScore += urgency * (0.65 + 0.35 * exclusivity) + utilizationBoost;

            hotReasons.push({
              productId: ing.productId,
              productName: name,
              batchId: soonBatch.id,
              remainingMs: remMs,
              atRiskQty: soonBatch.remainingQty,
              recipeQty: ing.quantity,
              unit,
            });
          }
        }
      }

      if (maxServings === Infinity) maxServings = 0;
      const inStoplist = !dish.isActive || maxServings === 0;
      const isHot = !inStoplist && hotReasons.length > 0;
      const hotScore = isHot ? Math.min(99, Math.round(rawHotScore)) : 0;

      hotReasons.sort((a, b) => a.remainingMs - b.remainingMs);

      return {
        dish,
        maxServings,
        inStoplist,
        missingIngredients,
        limitingIngredient,
        isHot,
        hotScore,
        hotReasons,
      };
    });
  }, [dishes, inventorySummary, nowMs]);

  const hotOffers = useMemo(() => {
    return dishAvailabilities
      .filter((d) => d.isHot)
      .sort((a, b) => b.hotScore - a.hotScore);
  }, [dishAvailabilities]);

  const reorderSuggestions = useMemo<ReorderSuggestion[]>(() => {
    return inventorySummary
      .filter((s) => s.availableQty <= s.product.minStockThreshold)
      .map((s) => {
        const blockedDishesCount = dishAvailabilities.filter(
          (da) => da.inStoplist && da.missingIngredients.some((m) => m.productId === s.product.id)
        ).length;
        const target = Math.ceil(s.product.minStockThreshold * 2.5);
        const recommendedQty = Math.max(s.product.minStockThreshold, target - s.availableQty);
        let priority: ReorderSuggestion['priority'] = 'MEDIUM';
        let label = 'Ниже порога';
        if (s.availableQty <= 0) {
          priority = 'CRITICAL';
          label = 'Стоп-лист';
        } else if (s.availableQty <= s.product.minStockThreshold * 0.45) {
          priority = 'HIGH';
          label = 'Скоро стоп';
        }
        return {
          product: s.product,
          availableQty: s.availableQty,
          recommendedQty,
          priority,
          label,
          blockedDishesCount,
        };
      })
      .sort((a, b) => {
        const rank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
        return rank[a.priority] - rank[b.priority];
      });
  }, [inventorySummary, dishAvailabilities]);

  const createSupply = useCallback(
    (supplyNumber: string, supplierName: string, items: SupplyItemInput[]) => {
      const cleanNum = supplyNumber.startsWith('#') ? supplyNumber : `#${supplyNumber}`;
      const supplyId = `sup-${Date.now()}`;
      const receivedAt = new Date(nowMs).toISOString();
      const prodMap = new Map(products.map((p) => [p.id, p]));

      const createdBatches: Batch[] = [];
      const createdMovs: InventoryMovement[] = [];

      const nextBatchStart = getNextSequenceNumber(
        batches.map((b) => b.id),
        231
      );

      items.forEach((item, idx) => {
        if (item.quantity <= 0) return;
        const prod = prodMap.get(item.productId);
        if (!prod) return;
        const batchNum = nextBatchStart + idx;
        const batchId = `#LOT-${batchNum}`;
        const expiresAt = item.expiresAt
          ? new Date(item.expiresAt).toISOString()
          : new Date(nowMs + (item.shelfLifeHours || prod.defaultShelfLifeHours) * 3600 * 1000).toISOString();

        createdBatches.push({
          id: batchId,
          supplyId,
          supplyNumber: cleanNum,
          productId: prod.id,
          initialQty: item.quantity,
          remainingQty: item.quantity,
          receivedAt,
          expiresAt,
          status: 'ACTIVE',
        });

        createdMovs.push({
          id: `mov-sup-${Date.now()}-${idx}`,
          movementType: 'SUPPLY_IN',
          direction: 'IN',
          productId: prod.id,
          batchId,
          supplyId,
          quantityDelta: item.quantity,
          balanceAfterBatch: item.quantity,
          reason: `Поставка ${cleanNum} · ${supplierName || 'Поставщик'}`,
          createdAt: receivedAt,
        });
      });

      if (createdBatches.length === 0) return;

      setBatches((prev) => [...createdBatches, ...prev]);
      setMovements((prev) => [...createdMovs, ...prev]);
      setSupplies((prev) => [
        {
          id: supplyId,
          supplyNumber: cleanNum,
          supplierName: supplierName || 'ООО «ЭкоФуд»',
          receivedAt,
          batchIds: createdBatches.map((b) => b.id),
        },
        ...prev,
      ]);

      pushToast(
        'success',
        `Поставка ${cleanNum} принята (${createdBatches.length} ${pluralizeRu(createdBatches.length, 'партия', 'партии', 'партий')})`
      );
    },
    [batches, nowMs, products, pushToast]
  );

  const createOrder = useCallback(
    (items: OrderItemInput[]): { ok: boolean; order: Order } => {
      const nextOrderNum = getNextSequenceNumber(
        orders.map((o) => o.orderNumber),
        843
      );
      const orderNum = `#ORD-${nextOrderNum}`;
      const orderId = `ord-${Date.now()}`;
      const createdAt = new Date(nowMs).toISOString();
      const dishMap = new Map(dishes.map((d) => [d.id, d]));
      const prodMap = new Map(products.map((p) => [p.id, p]));

      // Aggregate ingredient requirements
      const reqMap = new Map<string, number>();
      let totalPrice = 0;
      const itemLabels: string[] = [];

      for (const item of items) {
        if (item.quantity <= 0) continue;
        const dish = dishMap.get(item.dishId);
        if (!dish) continue;
        totalPrice += dish.price * item.quantity;
        itemLabels.push(`${dish.name} ×${item.quantity}`);
        for (const ing of dish.ingredients) {
          reqMap.set(ing.productId, (reqMap.get(ing.productId) || 0) + ing.quantity * item.quantity);
        }
      }

      // Check availability across active non-expired batches
      const shortages: OrderShortage[] = [];
      for (const [productId, requiredQty] of reqMap.entries()) {
        const prod = prodMap.get(productId);
        const avail = batches
          .filter(
            (b) =>
              b.productId === productId &&
              b.status === 'ACTIVE' &&
              b.remainingQty > 0 &&
              new Date(b.expiresAt).getTime() > nowMs
          )
          .reduce((acc, b) => acc + b.remainingQty, 0);

        if (avail < requiredQty) {
          shortages.push({
            productId,
            name: prod?.name ?? productId,
            unit: prod?.unit ?? 'g',
            requiredQty,
            availableQty: avail,
            shortageQty: requiredQty - avail,
          });
        }
      }

      if (shortages.length > 0) {
        const reasonText = `Дефицит: ${shortages
          .map((s) => `${s.name} (${s.availableQty}/${s.requiredQty} ${formatUnit(s.unit)})`)
          .join(', ')}`;
        const rejectedOrder: Order = {
          id: orderId,
          orderNumber: orderNum,
          status: 'REJECTED',
          items,
          totalPrice,
          deductionsSummary: reasonText,
          shortages,
          createdAt,
        };
        setOrders((prev) => [rejectedOrder, ...prev]);
        pushToast('error', `Ошибка дефицита: недостаточно ${shortages[0].name}`);
        return { ok: false, order: rejectedOrder };
      }

      // Perform FEFO deduction
      const updatedBatches = batches.map((b) => ({ ...b }));
      const newMovements: InventoryMovement[] = [];
      const dedSummaryParts: string[] = [];

      for (const [productId, requiredQty] of reqMap.entries()) {
        const prod = prodMap.get(productId);
        let leftToDeduct = requiredQty;
        const candidates = updatedBatches
          .filter(
            (b) =>
              b.productId === productId &&
              b.status === 'ACTIVE' &&
              b.remainingQty > 0 &&
              new Date(b.expiresAt).getTime() > nowMs
          )
          .sort((a, b) => {
            const diff = new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
            return diff !== 0 ? diff : new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime();
          });

        for (const b of candidates) {
          if (leftToDeduct <= 0) break;
          const take = Math.min(b.remainingQty, leftToDeduct);
          b.remainingQty = Math.round((b.remainingQty - take) * 100) / 100;
          if (b.remainingQty <= 0) {
            b.remainingQty = 0;
            b.status = 'DEPLETED';
          }
          leftToDeduct -= take;

          dedSummaryParts.push(`${prod?.name.split(' ')[0] ?? productId} ${b.id} (-${formatQty(take, prod?.unit ?? 'g')})`);
          newMovements.push({
            id: `mov-ord-${Date.now()}-${productId}-${b.id}`,
            movementType: 'ORDER_OUT',
            direction: 'OUT',
            productId,
            batchId: b.id,
            orderId,
            quantityDelta: -take,
            balanceAfterBatch: b.remainingQty,
            reason: `Заказ ${orderNum} · ${itemLabels[0] ?? 'Заказ'}`,
            createdAt,
          });
        }
      }

      const completedOrder: Order = {
        id: orderId,
        orderNumber: orderNum,
        status: 'COMPLETED',
        items,
        totalPrice,
        deductionsSummary: dedSummaryParts.slice(0, 3).join(', '),
        createdAt,
      };

      setBatches(updatedBatches);
      setMovements((prev) => [...newMovements, ...prev]);
      setOrders((prev) => [completedOrder, ...prev]);
      pushToast('success', `Заказ ${orderNum} оформлен · списано по ФЕФО`);
      return { ok: true, order: completedOrder };
    },
    [batches, dishes, nowMs, orders, products, pushToast]
  );

  const writeOffBatch = useCallback(
    (batchId: string, quantity: number, reason: string) => {
      const target = batches.find((b) => b.id === batchId);
      if (!target || quantity <= 0) return;
      const prod = products.find((p) => p.id === target.productId);
      const take = Math.min(target.remainingQty, quantity);
      const nextRemaining = Math.max(0, Math.round((target.remainingQty - take) * 100) / 100);

      setBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? {
                ...b,
                remainingQty: nextRemaining,
                status: nextRemaining === 0 ? 'DEPLETED' : b.status,
              }
            : b
        )
      );

      setMovements((prev) => [
        {
          id: `mov-man-${Date.now()}`,
          movementType: 'MANUAL_WRITEOFF',
          direction: 'OUT',
          productId: target.productId,
          batchId,
          quantityDelta: -take,
          balanceAfterBatch: nextRemaining,
          reason: `Ручное списание: ${reason}`,
          createdAt: new Date(nowMs).toISOString(),
        },
        ...prev,
      ]);

      pushToast('warning', `Списано ${formatQty(take, prod?.unit ?? 'g')} из партии ${batchId}`);
    },
    [batches, nowMs, products, pushToast]
  );

  const addProduct = useCallback(
    (p: Omit<Product, 'id'>) => {
      const newProd: Product = { ...p, id: `p-${Date.now()}` };
      setProducts((prev) => [...prev, newProd]);
      pushToast('success', `Ингредиент «${p.name}» добавлен`);
    },
    [pushToast]
  );

  const saveDish = useCallback(
    (dish: Dish) => {
      setDishes((prev) => {
        const exists = prev.some((d) => d.id === dish.id);
        return exists ? prev.map((d) => (d.id === dish.id ? dish : d)) : [...prev, dish];
      });
      pushToast('success', `Техкарта «${dish.name}» сохранена`);
    },
    [pushToast]
  );

  const acknowledgeAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
  }, []);

  const acknowledgeAllAlerts = useCallback(() => {
    setAlerts((prev) => prev.map((a) => ({ ...a, acknowledged: true })));
  }, []);

  const stepRandomOrder = useCallback(() => {
    const avail = dishAvailabilities.filter((d) => !d.inStoplist);
    if (avail.length === 0) {
      pushToast('warning', 'Нет доступных блюд для генерации заказа');
      return;
    }
    const pick = avail[Math.floor(Math.random() * avail.length)];
    createOrder([{ dishId: pick.dish.id, quantity: 1 }]);
  }, [createOrder, dishAvailabilities, pushToast]);

  const stepRandomSupply = useCallback(() => {
    const nextSupNum = getNextSequenceNumber(
      supplies.map((s) => s.supplyNumber),
      220
    );
    const supNum = `#IN-${nextSupNum}`;
    const items: SupplyItemInput[] =
      reorderSuggestions.length > 0
        ? reorderSuggestions.slice(0, 2).map((r) => ({
            productId: r.product.id,
            quantity: r.recommendedQty,
            shelfLifeHours: r.product.defaultShelfLifeHours,
          }))
        : [
            { productId: 'p-chicken', quantity: 4000, shelfLifeHours: 48 },
            { productId: 'p-lavash', quantity: 60, shelfLifeHours: 72 },
          ];
    createSupply(supNum, 'ООО «ЭкоФуд» (Симулятор)', items);
  }, [createSupply, reorderSuggestions, supplies]);

  const openNewSupply = useCallback((prefill?: SupplyItemInput[]) => {
    setNewSupplyPrefill(prefill ?? null);
    setNewSupplyOpen(true);
  }, []);

  const closeNewSupply = useCallback(() => {
    setNewSupplyOpen(false);
    setNewSupplyPrefill(null);
  }, []);

  const openWriteOff = useCallback((batchId?: string) => {
    const firstActive = batches.find((b) => b.status === 'ACTIVE' && b.remainingQty > 0);
    setWriteOffBatchId(batchId || firstActive?.id || null);
  }, [batches]);

  const closeWriteOff = useCallback(() => setWriteOffBatchId(null), []);

  const toggleSimulator = useCallback(() => setSimulatorRunning((v) => !v), []);

  const value = useMemo<AppContextValue>(
    () => ({
      nowMs,
      connectionMode,
      activeShift,
      cycleShift,
      products,
      dishes,
      batches,
      supplies,
      orders,
      movements,
      alerts,
      inventorySummary,
      dishAvailabilities,
      hotOffers,
      reorderSuggestions,
      toasts,
      isLoadingSkeleton,
      setIsLoadingSkeleton,
      newSupplyOpen,
      newSupplyPrefill,
      openNewSupply,
      closeNewSupply,
      writeOffBatchId,
      openWriteOff,
      closeWriteOff,
      alertsOpen,
      setAlertsOpen,
      simulatorOpen,
      setSimulatorOpen,
      mobileMoreOpen,
      setMobileMoreOpen,
      simulatorRunning,
      simulatorSpeed,
      toggleSimulator,
      setSimulatorSpeed,
      stepRandomOrder,
      stepRandomSupply,
      createSupply,
      createOrder,
      writeOffBatch,
      addProduct,
      saveDish,
      acknowledgeAlert,
      acknowledgeAllAlerts,
      dismissToast,
    }),
    [
      nowMs,
      connectionMode,
      activeShift,
      cycleShift,
      products,
      dishes,
      batches,
      supplies,
      orders,
      movements,
      alerts,
      inventorySummary,
      dishAvailabilities,
      hotOffers,
      reorderSuggestions,
      toasts,
      isLoadingSkeleton,
      newSupplyOpen,
      newSupplyPrefill,
      openNewSupply,
      closeNewSupply,
      writeOffBatchId,
      openWriteOff,
      closeWriteOff,
      alertsOpen,
      simulatorOpen,
      mobileMoreOpen,
      simulatorRunning,
      simulatorSpeed,
      toggleSimulator,
      stepRandomOrder,
      stepRandomSupply,
      createSupply,
      createOrder,
      writeOffBatch,
      addProduct,
      saveDish,
      acknowledgeAlert,
      acknowledgeAllAlerts,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
