import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  USE_MOCKS,
  apiClient,
  getAuthToken,
  normalizeBatchCode,
  setAuthToken,
  setUnauthorizedHandler,
} from '../api/client';
import { createInitialSeed } from '../data/mockSeed';
import type {
  AuthUser,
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
  const critHours = Math.max(2, warnHours * 0.25);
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
  id: 'morning' | 'evening' | 'full' | 'closed';
  label: string;
  hours: string;
}

const SHIFT_MORNING: ShiftPreset = { id: 'morning', label: 'Утренняя', hours: '09:00 – 16:00' };
const SHIFT_EVENING: ShiftPreset = { id: 'evening', label: 'Вечерняя', hours: '16:00 – 23:00' };
const SHIFT_FULL: ShiftPreset = { id: 'full', label: 'Полная', hours: '09:00 – 23:00' };
const SHIFT_CLOSED: ShiftPreset = { id: 'closed', label: 'Закрыто', hours: '23:00 – 09:00' };

export const SHIFT_PRESETS: ShiftPreset[] = [SHIFT_MORNING, SHIFT_EVENING, SHIFT_FULL, SHIFT_CLOSED];

export function getAutoShiftByTime(ms: number): ShiftPreset {
  const hour = new Date(ms).getHours();
  if (hour >= 9 && hour < 16) return SHIFT_MORNING;
  if (hour >= 16 && hour < 23) return SHIFT_EVENING;
  return SHIFT_CLOSED;
}

export type ConnectionMode = 'demo' | 'online' | 'offline';

interface AppContextValue {
  currentUser: AuthUser | null;
  authChecking: boolean;
  isManager: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  updateCurrentUser: (user: AuthUser) => void;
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
  accountSettingsOpen: boolean;
  setAccountSettingsOpen: (v: boolean) => void;
  // Simulator
  simulatorRunning: boolean;
  simulatorSpeed: 1 | 10 | 60;
  toggleSimulator: () => Promise<void> | void;
  setSimulatorSpeed: (s: 1 | 10 | 60) => Promise<void> | void;
  stepRandomOrder: () => Promise<void>;
  stepRandomSupply: () => Promise<void>;
  stepTimeForward: () => Promise<void>;
  // Mutations
  createSupply: (supplyNumber: string, supplierName: string, items: SupplyItemInput[]) => Promise<void>;
  createOrder: (items: OrderItemInput[]) => Promise<{ ok: boolean; order: Order }>;
  writeOffBatch: (batchId: string, quantity: number, reason: string) => Promise<void>;
  addProduct: (p: Omit<Product, 'id'>) => Promise<void>;
  saveDish: (dish: Dish) => Promise<Dish | undefined>;
  acknowledgeAlert: (id: string) => void;
  acknowledgeAllAlerts: () => void;
  pushToast: (variant: ToastItem['variant'], message: string) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function speedToStepMinutes(speed: 1 | 10 | 60): number {
  if (speed === 1) return 5;
  if (speed === 10) return 30;
  return 120;
}

function stepMinutesToSpeed(stepMinutes: number): 1 | 10 | 60 {
  if (stepMinutes >= 90) return 60;
  if (stepMinutes >= 20) return 10;
  return 1;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initial] = useState(() => (USE_MOCKS ? createInitialSeed(Date.now()) : null));
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const isManager = currentUser?.role === 'MANAGER';
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [products, setProducts] = useState<Product[]>(initial?.products ?? []);
  const [dishes, setDishes] = useState<Dish[]>(initial?.dishes ?? []);
  const [batches, setBatches] = useState<Batch[]>(initial?.batches ?? []);
  const [supplies, setSupplies] = useState<Supply[]>(initial?.supplies ?? []);
  const [orders, setOrders] = useState<Order[]>(initial?.orders ?? []);
  const [movements, setMovements] = useState<InventoryMovement[]>(initial?.movements ?? []);
  const [alerts, setAlerts] = useState<ExpiryAlert[]>(initial?.alerts ?? []);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isLoadingSkeleton, setIsLoadingSkeleton] = useState(!USE_MOCKS);

  const [newSupplyOpen, setNewSupplyOpen] = useState(false);
  const [newSupplyPrefill, setNewSupplyPrefill] = useState<SupplyItemInput[] | null>(null);
  const [writeOffBatchId, setWriteOffBatchId] = useState<string | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);

  const [simulatorRunning, setSimulatorRunning] = useState(USE_MOCKS);
  const [simulatorSpeed, setSimulatorSpeedState] = useState<1 | 10 | 60>(1);
  const [shiftMode, setShiftMode] = useState<'auto' | 'full'>('auto');
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>(USE_MOCKS ? 'demo' : 'online');

  const prevAlertsOpenRef = useRef(false);
  const dismissedAlertKeysRef = useRef<Set<string>>(new Set());
  const refreshTimerRef = useRef<number | null>(null);

  const activeShift = shiftMode === 'full' ? SHIFT_FULL : getAutoShiftByTime(nowMs);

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
    const nextMode = shiftMode === 'full' ? 'auto' : 'full';
    const nextShift = nextMode === 'full' ? SHIFT_FULL : getAutoShiftByTime(nowMs);
    setShiftMode(nextMode);
    pushToast(
      'success',
      nextMode === 'full'
        ? `Смена: ${nextShift.label} (${nextShift.hours})`
        : `Смена по времени: ${nextShift.label} (${nextShift.hours})`,
    );
  }, [shiftMode, nowMs, pushToast]);

  const login = useCallback(
    async (username: string, password: string) => {
      const normalized = username.trim().toLowerCase();
      if (USE_MOCKS) {
        let demoUser: AuthUser | null = null;
        if (normalized === 'manager' && password === 'manager123') {
          demoUser = { id: 'demo-manager', username: 'manager', fullName: 'Анна Соколова', role: 'MANAGER', isActive: true };
        } else if (normalized === 'cashier' && password === 'cashier123') {
          demoUser = { id: 'demo-cashier', username: 'cashier', fullName: 'Дмитрий Орлов', role: 'CASHIER', isActive: true };
        }
        if (!demoUser) {
          throw new Error('Неверный логин или пароль');
        }
        try {
          localStorage.setItem('shaurmek_mock_user', JSON.stringify(demoUser));
        } catch {
          // ignore storage quota errors
        }
        setCurrentUser(demoUser);
        pushToast('success', `Добро пожаловать, ${demoUser.fullName}`);
        return;
      }

      const res = await apiClient.login(normalized, password);
      setCurrentUser(res.user);
      pushToast('success', `Добро пожаловать, ${res.user.fullName}`);
    },
    [pushToast]
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    try {
      localStorage.removeItem('shaurmek_mock_user');
    } catch {
      // ignore storage errors
    }
    setCurrentUser(null);
    setAlertsOpen(false);
    setSimulatorOpen(false);
    setNewSupplyOpen(false);
    setWriteOffBatchId(null);
    setMobileMoreOpen(false);
    setAccountSettingsOpen(false);
    pushToast('warning', 'Вы вышли из системы');
  }, [pushToast]);

  const updateCurrentUser = useCallback((user: AuthUser) => {
    setCurrentUser(user);
    if (USE_MOCKS) {
      try {
        localStorage.setItem('shaurmek_mock_user', JSON.stringify(user));
      } catch {
        // ignore storage quota errors
      }
    }
  }, []);

  // Restore session and subscribe to global 401 unauthorized events
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
      setAlertsOpen(false);
      setSimulatorOpen(false);
      setNewSupplyOpen(false);
      setWriteOffBatchId(null);
      setMobileMoreOpen(false);
      setAccountSettingsOpen(false);
      pushToast('warning', 'Сессия истекла, выполните вход повторно');
    });

    if (USE_MOCKS) {
      try {
        const raw = localStorage.getItem('shaurmek_mock_user');
        if (raw) {
          setCurrentUser(JSON.parse(raw) as AuthUser);
        }
      } catch {
        // ignore invalid stored mock user
      }
      setAuthChecking(false);
      return () => setUnauthorizedHandler(null);
    }

    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return () => setUnauthorizedHandler(null);
    }

    let cancelled = false;
    apiClient
      .getMe()
      .then((user) => {
        if (!cancelled) setCurrentUser(user);
      })
      .catch(() => {
        setAuthToken(null);
        if (!cancelled) setCurrentUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
    };
  }, [pushToast]);

  // Prune acknowledged alerts when drawer closes so next open starts clean
  useEffect(() => {
    if (prevAlertsOpenRef.current && !alertsOpen) {
      setAlerts((prev) => {
        prev.forEach((a) => {
          if (a.acknowledged) dismissedAlertKeysRef.current.add(`${a.batchId}:${a.level}`);
        });
        return prev.filter((a) => !a.acknowledged);
      });
    }
    prevAlertsOpenRef.current = alertsOpen;
  }, [alertsOpen]);

  const syncBatchAlerts = useCallback(
    (nextProducts: Product[], nextBatches: Batch[], refNowMs: number) => {
      const prodMap = new Map(nextProducts.map((p) => [p.id, p]));
      const generated: ExpiryAlert[] = [];

      nextBatches.forEach((b) => {
        const prod = prodMap.get(b.productId);
        const lvl = getBatchFreshness(b, prod, refNowMs);
        if (lvl !== 'CRITICAL' && lvl !== 'EXPIRING_SOON') return;
        const alertLevel: ExpiryAlert['level'] = lvl === 'CRITICAL' ? 'CRITICAL' : 'WARNING';
        const key = `${b.id}:${alertLevel}`;
        if (dismissedAlertKeysRef.current.has(key)) return;
        const remMs = new Date(b.expiresAt).getTime() - refNowMs;
        generated.push({
          id: `live-${key}`,
          batchId: b.id,
          productId: b.productId,
          level: alertLevel,
          message: `${prod?.name ?? 'Продукт'} ${b.code ?? b.id} истекает через ${formatRemaining(remMs)}`,
          details: `Остаток ${formatQty(b.remainingQty, prod?.unit ?? 'g')} · приоритет ФЕФО`,
          triggeredAt: b.expiresAt,
          acknowledged: false,
        });
      });

      setAlerts((prev) => {
        const prevMap = new Map(prev.map((a) => [`${a.batchId}:${a.level}`, a]));
        const expiredKeep = prev.filter((a) => a.level === 'EXPIRED' && !dismissedAlertKeysRef.current.has(`${a.batchId}:${a.level}`));
        const merged = generated.map((g) => {
          const old = prevMap.get(`${g.batchId}:${g.level}`);
          return old ? { ...g, acknowledged: old.acknowledged } : g;
        });
        return [...expiredKeep, ...merged];
      });
    },
    []
  );

  const refreshFromBackend = useCallback(
    async (withSkeleton = false) => {
      if (USE_MOCKS || !currentUser) return;
      if (withSkeleton) setIsLoadingSkeleton(true);
      try {
        const managerMode = currentUser.role === 'MANAGER';
        const [health, prods, dsh, sups, movs, ords, simStatus] = await Promise.all([
          apiClient.getHealth(),
          apiClient.getProducts(),
          apiClient.getDishes(),
          managerMode ? apiClient.getSupplies() : Promise.resolve([] as Supply[]),
          apiClient.getMovements(),
          apiClient.getOrders(),
          managerMode ? apiClient.getSimulatorStatus() : Promise.resolve(null),
        ]);

        const supplyMap = new Map(sups.map((s) => [s.id, s.supplyNumber]));
        const bts = await apiClient.getBatches(supplyMap);
        const serverNowMs = new Date(simStatus?.virtualNow || health.time).getTime();

        setProducts(prods);
        setDishes(dsh);
        setSupplies(sups);
        setBatches(bts);
        setMovements(movs);
        setOrders(ords);
        setNowMs(Number.isFinite(serverNowMs) ? serverNowMs : Date.now());
        if (simStatus) {
          setSimulatorRunning(simStatus.running);
          setSimulatorSpeedState(stepMinutesToSpeed(simStatus.stepMinutes));
        }
        setConnectionMode('online');
        syncBatchAlerts(prods, bts, Number.isFinite(serverNowMs) ? serverNowMs : Date.now());
      } catch (err) {
        setConnectionMode('offline');
        if (withSkeleton) {
          pushToast(
            'error',
            err instanceof ApiError ? `Ошибка сервера: ${err.message}` : 'Не удалось подключиться к серверу API'
          );
        }
      } finally {
        if (withSkeleton) setIsLoadingSkeleton(false);
      }
    },
    [currentUser, pushToast, syncBatchAlerts]
  );

  // Initial load + SSE live stream when connected to FastAPI
  useEffect(() => {
    if (USE_MOCKS) {
      setConnectionMode('demo');
      return;
    }
    if (!currentUser) {
      return;
    }

    refreshFromBackend(true);

    const scheduleRefresh = () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        refreshFromBackend(false);
      }, 250);
    };

    const unsub = apiClient.subscribeEvents(
      (type, data) => {
        if (type === 'batch.expired' && data) {
          const batchId = String(data.batch_id || '');
          const batchCode = normalizeBatchCode(String(data.batch_code || batchId));
          const prodName = String(data.product_name || 'Партия');
          const key = `${batchId}:EXPIRED`;
          if (batchId && !dismissedAlertKeysRef.current.has(key)) {
            setAlerts((prev) => {
              if (prev.some((a) => `${a.batchId}:${a.level}` === key)) return prev;
              return [
                {
                  id: `sse-${key}`,
                  batchId,
                  productId: String(data.product_id || ''),
                  level: 'EXPIRED',
                  message: `${prodName} ${batchCode} просрочена`,
                  details: 'Автосписание по истечении срока годности',
                  triggeredAt: new Date().toISOString(),
                  acknowledged: false,
                },
                ...prev,
              ];
            });
          }
          pushToast('warning', `Автосписание просрочки: ${prodName} ${batchCode}`);
        } else if (type === 'batch.expiring' && data) {
          const batchId = String(data.batch_id || '');
          const batchCode = normalizeBatchCode(String(data.batch_code || batchId));
          const prodName = String(data.product_name || 'Партия');
          const level = data.freshness === 'CRITICAL' ? 'CRITICAL' : 'WARNING';
          const key = `${batchId}:${level}`;
          if (batchId && !dismissedAlertKeysRef.current.has(key)) {
            setAlerts((prev) => {
              if (prev.some((a) => `${a.batchId}:${a.level}` === key)) return prev;
              return [
                {
                  id: `sse-${key}`,
                  batchId,
                  productId: String(data.product_id || ''),
                  level,
                  message: `${prodName} ${batchCode} скоро истекает`,
                  details: `Приоритетное списание по ФЕФО`,
                  triggeredAt: new Date().toISOString(),
                  acknowledged: false,
                },
                ...prev,
              ];
            });
          }
        }
        scheduleRefresh();
      },
      (status) => setConnectionMode(status)
    );

    return () => {
      unsub();
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    };
  }, [currentUser, pushToast, refreshFromBackend]);

  // Optimized simulation clock in mock mode
  useEffect(() => {
    if (!USE_MOCKS || !simulatorRunning) return;
    const intervalMs = simulatorSpeed === 1 ? 10000 : 2000;
    const stepMs = intervalMs * simulatorSpeed;
    const interval = setInterval(() => {
      setNowMs((prev) => prev + stepMs);
    }, intervalMs);
    return () => clearInterval(interval);
  }, [simulatorRunning, simulatorSpeed]);

  // Auto-writeoff expired active batches in mock mode only
  useEffect(() => {
    if (!USE_MOCKS) return;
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
        batchCode: b.code ?? b.id,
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
        message: `${prod?.name ?? 'Продукт'} ${b.code ?? b.id} просрочена`,
        details: `Автосписание (-${formatQty(b.remainingQty, prod?.unit ?? 'g')})`,
        triggeredAt: new Date(nowMs).toISOString(),
        acknowledged: false,
      });
      pushToast(
        'warning',
        `Автосписание: ${prod?.name ?? 'Партия'} ${b.code ?? b.id} (-${formatQty(b.remainingQty, prod?.unit ?? 'g')})`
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
        const canMake = ing.quantity > 0 ? Math.floor(avail / ing.quantity) : 0;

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
            const servingsInBatch = Math.min(30, soonBatch.remainingQty / Math.max(1, ing.quantity));
            const utilizationBoost = Math.min(20, servingsInBatch * 0.6);
            rawHotScore += urgency * (0.65 + 0.35 * exclusivity) + utilizationBoost;

            hotReasons.push({
              productId: ing.productId,
              productName: name,
              batchId: soonBatch.id,
              batchCode: soonBatch.code ?? soonBatch.id,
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
    async (supplyNumber: string, supplierName: string, items: SupplyItemInput[]) => {
      const cleanNum = supplyNumber.startsWith('#') ? supplyNumber : `#${supplyNumber}`;
      const validItems = items.filter((i) => i.quantity > 0);
      if (validItems.length === 0) return;

      if (!USE_MOCKS) {
        try {
          const created = await apiClient.createSupply({
            supplyNumber: cleanNum,
            supplierName: supplierName || 'ООО «ЭкоФуд»',
            items: validItems,
          });
          pushToast(
            'success',
            `Поставка ${created.supplyNumber} принята (${created.batchIds.length} ${pluralizeRu(created.batchIds.length, 'партия', 'партии', 'партий')})`
          );
          await refreshFromBackend(false);
        } catch (err) {
          pushToast(
            'error',
            err instanceof ApiError ? err.message : 'Не удалось провести поставку'
          );
        }
        return;
      }

      const supplyId = `sup-${Date.now()}`;
      const receivedAt = new Date(nowMs).toISOString();
      const prodMap = new Map(products.map((p) => [p.id, p]));
      const createdBatches: Batch[] = [];
      const createdMovs: InventoryMovement[] = [];

      const nextBatchStart = getNextSequenceNumber(
        batches.map((b) => b.id),
        231
      );

      validItems.forEach((item, idx) => {
        const prod = prodMap.get(item.productId);
        if (!prod) return;
        const batchNum = nextBatchStart + idx;
        const batchId = `#LOT-${batchNum}`;
        const expiresAt = item.expiresAt
          ? new Date(item.expiresAt).toISOString()
          : new Date(nowMs + (item.shelfLifeHours || prod.defaultShelfLifeHours) * 3600 * 1000).toISOString();

        createdBatches.push({
          id: batchId,
          code: batchId,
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
          batchCode: batchId,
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
    [batches, nowMs, products, pushToast, refreshFromBackend]
  );

  const createOrder = useCallback(
    async (items: OrderItemInput[]): Promise<{ ok: boolean; order: Order }> => {
      if (!USE_MOCKS) {
        try {
          const result = await apiClient.createOrder(items);
          if (result.ok) {
            pushToast('success', `Заказ ${result.order.orderNumber} оформлен · списано по ФЕФО`);
          } else {
            const firstShortage = result.order.shortages?.[0];
            pushToast(
              'error',
              firstShortage
                ? `Ошибка дефицита: недостаточно ${firstShortage.name}`
                : 'Заказ отклонён: недостаточно ингредиентов'
            );
          }
          await refreshFromBackend(false);
          return result;
        } catch (err) {
          pushToast(
            'error',
            err instanceof ApiError ? err.message : 'Не удалось оформить заказ'
          );
          throw err;
        }
      }

      const nextOrderNum = getNextSequenceNumber(
        orders.map((o) => o.orderNumber),
        843
      );
      const orderNum = `#ORD-${nextOrderNum}`;
      const orderId = `ord-${Date.now()}`;
      const createdAt = new Date(nowMs).toISOString();
      const dishMap = new Map(dishes.map((d) => [d.id, d]));
      const prodMap = new Map(products.map((p) => [p.id, p]));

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

      // Perform FEFO deduction in mock mode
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
            batchCode: b.code ?? b.id,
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
    [batches, dishes, nowMs, orders, products, pushToast, refreshFromBackend]
  );

  const writeOffBatch = useCallback(
    async (batchId: string, quantity: number, reason: string) => {
      const target = batches.find((b) => b.id === batchId);
      if (!target || quantity <= 0) return;
      const prod = products.find((p) => p.id === target.productId);

      if (!USE_MOCKS) {
        try {
          await apiClient.writeOffBatch({ batchId, quantity, reason });
          pushToast(
            'warning',
            `Списано ${formatQty(quantity, prod?.unit ?? 'g')} из партии ${target.code ?? batchId}`
          );
          await refreshFromBackend(false);
        } catch (err) {
          pushToast(
            'error',
            err instanceof ApiError ? err.message : 'Не удалось выполнить списание'
          );
        }
        return;
      }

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
          batchCode: target.code ?? batchId,
          quantityDelta: -take,
          balanceAfterBatch: nextRemaining,
          reason: `Ручное списание: ${reason}`,
          createdAt: new Date(nowMs).toISOString(),
        },
        ...prev,
      ]);

      pushToast('warning', `Списано ${formatQty(take, prod?.unit ?? 'g')} из партии ${target.code ?? batchId}`);
    },
    [batches, nowMs, products, pushToast, refreshFromBackend]
  );

  const addProduct = useCallback(
    async (p: Omit<Product, 'id'>) => {
      if (!USE_MOCKS) {
        try {
          const created = await apiClient.createProduct(p);
          pushToast('success', `Ингредиент «${created.name}» добавлен`);
          await refreshFromBackend(false);
        } catch (err) {
          pushToast(
            'error',
            err instanceof ApiError ? err.message : 'Не удалось добавить продукт'
          );
        }
        return;
      }

      const newProd: Product = { ...p, id: `p-${Date.now()}` };
      setProducts((prev) => [...prev, newProd]);
      pushToast('success', `Ингредиент «${p.name}» добавлен`);
    },
    [pushToast, refreshFromBackend]
  );

  const saveDish = useCallback(
    async (dish: Dish): Promise<Dish | undefined> => {
      if (!USE_MOCKS) {
        try {
          const isExisting = !dish.id.startsWith('d-') && dishes.some((d) => d.id === dish.id);
          const saved = isExisting ? await apiClient.updateDish(dish) : await apiClient.createDish(dish);
          pushToast('success', `Техкарта «${saved.name}» сохранена`);
          await refreshFromBackend(false);
          return saved;
        } catch (err) {
          pushToast(
            'error',
            err instanceof ApiError ? err.message : 'Не удалось сохранить техкарту'
          );
          return undefined;
        }
      }

      setDishes((prev) => {
        const exists = prev.some((d) => d.id === dish.id);
        return exists ? prev.map((d) => (d.id === dish.id ? dish : d)) : [...prev, dish];
      });
      pushToast('success', `Техкарта «${dish.name}» сохранена`);
      return dish;
    },
    [dishes, pushToast, refreshFromBackend]
  );

  const acknowledgeAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
  }, []);

  const acknowledgeAllAlerts = useCallback(() => {
    setAlerts((prev) => prev.map((a) => ({ ...a, acknowledged: true })));
  }, []);

  const toggleSimulator = useCallback(async () => {
    if (USE_MOCKS) {
      setSimulatorRunning((v) => !v);
      return;
    }
    try {
      if (simulatorRunning) {
        await apiClient.stopSimulator();
        setSimulatorRunning(false);
      } else {
        await apiClient.startSimulator(speedToStepMinutes(simulatorSpeed));
        setSimulatorRunning(true);
      }
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Ошибка управления симулятором');
    }
  }, [pushToast, simulatorRunning, simulatorSpeed]);

  const setSimulatorSpeed = useCallback(
    async (spd: 1 | 10 | 60) => {
      setSimulatorSpeedState(spd);
      if (!USE_MOCKS && simulatorRunning) {
        try {
          await apiClient.startSimulator(speedToStepMinutes(spd));
        } catch {
          // ignore transient error
        }
      }
    },
    [simulatorRunning]
  );

  const stepRandomOrder = useCallback(async () => {
    const avail = dishAvailabilities.filter((d) => !d.inStoplist);
    if (avail.length === 0) {
      pushToast('warning', 'Нет доступных блюд для генерации заказа');
      return;
    }
    const pick = avail[Math.floor(Math.random() * avail.length)];
    await createOrder([{ dishId: pick.dish.id, quantity: 1 }]);
  }, [createOrder, dishAvailabilities, pushToast]);

  const stepRandomSupply = useCallback(async () => {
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
        : products.slice(0, 2).map((p) => ({
            productId: p.id,
            quantity: p.unit === 'pcs' ? 50 : Math.max(1000, p.minStockThreshold),
            shelfLifeHours: p.defaultShelfLifeHours,
          }));
    if (items.length === 0) return;
    await createSupply(supNum, 'ООО «ЭкоФуд» (Симулятор)', items);
  }, [createSupply, products, reorderSuggestions, supplies]);

  const stepTimeForward = useCallback(async () => {
    const mins = speedToStepMinutes(simulatorSpeed);
    if (USE_MOCKS) {
      setNowMs((prev) => prev + mins * 60 * 1000);
      pushToast('success', `Время сдвинуто на +${mins} мин`);
      return;
    }
    try {
      await apiClient.stepSimulator(mins);
      await refreshFromBackend(false);
      pushToast('success', `Симулятор: выполнен шаг (+${mins} мин)`);
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Ошибка шага симулятора');
    }
  }, [pushToast, refreshFromBackend, simulatorSpeed]);

  const openNewSupply = useCallback((prefill?: SupplyItemInput[]) => {
    setNewSupplyPrefill(prefill ?? null);
    setNewSupplyOpen(true);
  }, []);

  const closeNewSupply = useCallback(() => {
    setNewSupplyOpen(false);
    setNewSupplyPrefill(null);
  }, []);

  const openWriteOff = useCallback(
    (batchId?: string) => {
      const firstActive = batches.find((b) => b.status === 'ACTIVE' && b.remainingQty > 0);
      setWriteOffBatchId(batchId || firstActive?.id || null);
    },
    [batches]
  );

  const closeWriteOff = useCallback(() => setWriteOffBatchId(null), []);

  const value = useMemo<AppContextValue>(
    () => ({
      currentUser,
      authChecking,
      isManager,
      login,
      logout,
      updateCurrentUser,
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
      accountSettingsOpen,
      setAccountSettingsOpen,
      simulatorRunning,
      simulatorSpeed,
      toggleSimulator,
      setSimulatorSpeed,
      stepRandomOrder,
      stepRandomSupply,
      stepTimeForward,
      createSupply,
      createOrder,
      writeOffBatch,
      addProduct,
      saveDish,
      acknowledgeAlert,
      acknowledgeAllAlerts,
      pushToast,
      dismissToast,
    }),
    [
      currentUser,
      authChecking,
      isManager,
      login,
      logout,
      updateCurrentUser,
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
      accountSettingsOpen,
      simulatorRunning,
      simulatorSpeed,
      toggleSimulator,
      setSimulatorSpeed,
      stepRandomOrder,
      stepRandomSupply,
      stepTimeForward,
      createSupply,
      createOrder,
      writeOffBatch,
      addProduct,
      saveDish,
      acknowledgeAlert,
      acknowledgeAllAlerts,
      pushToast,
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
