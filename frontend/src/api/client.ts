import type {
  AnalyticsPeriod,
  BackendSimulatorStatus,
  Batch,
  Dish,
  InventoryMovement,
  LiveForecastOut,
  LiveShortageAnalytics,
  LiveWriteOffAnalytics,
  Order,
  OrderItemInput,
  OrderShortage,
  Product,
  Supply,
  SupplyItemInput,
  Unit,
  UserRole,
  AuthUser,
} from '../types/inventory';

const BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
export const ENABLE_SIMULATOR = import.meta.env.VITE_ENABLE_SIMULATOR !== 'false';
export const ENABLE_DEMO_LOGIN = import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false';
const TOKEN_STORAGE_KEY = 'shaurmek_auth_token';

let unauthorizedHandler: (() => void) | null = null;

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function setUnauthorizedHandler(cb: (() => void) | null): void {
  unauthorizedHandler = cb;
}

export function normalizeBatchCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '#LOT-0000';
  if (/^#?LOT-/i.test(trimmed)) return `#${trimmed.replace(/^#/, '').toUpperCase()}`;
  const m = trimmed.match(/^#?B-([A-Za-z0-9-]+)$/i);
  if (m) return `#LOT-${m[1].toUpperCase()}`;
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

export function normalizeSupplyCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '#IN-0000';
  if (/^#?IN-/i.test(trimmed)) return `#${trimmed.replace(/^#/, '').toUpperCase()}`;
  const seedMatch = trimmed.match(/^#?SUP-(?:SEED|\d{4})-(\d+)$/i);
  if (seedMatch) return `#IN-${seedMatch[1]}`;
  const supMatch = trimmed.match(/^#?SUP-([A-Za-z0-9-]+)$/i);
  if (supMatch) return `#IN-${supMatch[1].toUpperCase()}`;
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

export function normalizeOrderCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '#ORD-0000';
  const m = trimmed.match(/^#?ORD-\d{6}-([A-Za-z0-9]+)$/i);
  if (m) return `#ORD-${m[1].toUpperCase()}`;
  if (/^#?ORD-/i.test(trimmed)) return `#${trimmed.replace(/^#/, '').toUpperCase()}`;
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

function unitRu(unit: Unit): string {
  if (unit === 'g') return 'г';
  if (unit === 'ml') return 'мл';
  return 'шт';
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}/api/v1${path}`, {
    ...init,
    headers,
  });

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') {
      setAuthToken(null);
      unauthorizedHandler?.();
    }
    throw new ApiError(res.status, (typeof data?.detail === 'string' && data.detail) || `HTTP ${res.status}`, data);
  }
  return data as T;
}

/* ---------- Backend DTOs (snake_case) ---------- */
interface RawProduct {
  id: string;
  sku: string;
  name: string;
  category: Product['category'];
  unit: Unit;
  default_shelf_life_hours: number;
  expiry_warning_hours: number;
  min_stock_threshold: number;
}

interface RawDish {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  is_active: boolean;
  ingredients: { product_id: string; product_name: string; unit: Unit; quantity: number }[];
}

interface RawSupply {
  id: string;
  supply_number: string;
  supplier_name?: string | null;
  received_at: string;
  items: { batch_id: string; batch_code: string; product_id: string; quantity: number }[];
}

interface RawBatch {
  id: string;
  code: string;
  supply_id: string;
  product_id: string;
  initial_qty: number;
  remaining_qty: number;
  expired_qty: number;
  received_at: string;
  expires_at: string;
  status: Batch['status'];
}

interface RawMovement {
  id: string;
  movement_type: InventoryMovement['movementType'];
  direction: 'IN' | 'OUT';
  product_id: string;
  batch_id: string;
  batch_code: string;
  supply_id?: string | null;
  order_id?: string | null;
  quantity_delta: number;
  balance_after_batch: number;
  reason?: string | null;
  created_at: string;
}

interface RawOrder {
  id: string;
  order_number: string;
  status: 'COMPLETED' | 'REJECTED';
  total_amount: number;
  created_at: string;
  items: { dish_id: string; dish_name: string; quantity: number; unit_price: number }[];
  shortages?: {
    product_id: string;
    name: string;
    unit: Unit;
    required_qty: number;
    available_qty: number;
    shortage_qty: number;
  }[];
  consumption?: {
    product_id: string;
    name: string;
    unit: Unit;
    quantity: number;
    batches: { batch_id: string; batch_code: string; quantity: number }[];
  }[];
}

interface RawPage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

/* ---------- Mappers ---------- */
function mapProduct(r: RawProduct): Product {
  return {
    id: r.id,
    sku: r.sku,
    name: r.name,
    category: r.category,
    unit: r.unit,
    defaultShelfLifeHours: Number(r.default_shelf_life_hours),
    expiryWarningHours: Number(r.expiry_warning_hours),
    minStockThreshold: Number(r.min_stock_threshold),
  };
}

function mapDish(r: RawDish): Dish {
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? undefined,
    price: Number(r.price),
    isActive: r.is_active,
    ingredients: r.ingredients.map((i) => ({
      productId: i.product_id,
      quantity: Number(i.quantity),
    })),
  };
}

function mapSupply(r: RawSupply): Supply {
  return {
    id: r.id,
    supplyNumber: normalizeSupplyCode(r.supply_number),
    supplierName: r.supplier_name || 'Поставщик',
    receivedAt: r.received_at,
    batchIds: r.items.map((i) => i.batch_id),
  };
}

function mapBatch(r: RawBatch, supplyNumberById: Map<string, string>): Batch {
  return {
    id: r.id,
    code: normalizeBatchCode(r.code),
    supplyId: r.supply_id,
    supplyNumber: supplyNumberById.get(r.supply_id) ?? '#IN-0000',
    productId: r.product_id,
    initialQty: Number(r.initial_qty),
    remainingQty: Number(r.remaining_qty),
    expiredQty: Number(r.expired_qty),
    receivedAt: r.received_at,
    expiresAt: r.expires_at,
    status: r.status,
  };
}

function mapMovement(r: RawMovement): InventoryMovement {
  const code = normalizeBatchCode(r.batch_code);
  const defaultReason =
    r.movement_type === 'SUPPLY_IN'
      ? `Поставка · ${code}`
      : r.movement_type === 'ORDER_OUT'
        ? `Списание по ФЕФО · ${code}`
        : r.movement_type === 'EXPIRY_WRITEOFF'
          ? 'Автосписание по истечении срока годности'
          : 'Ручное списание';

  return {
    id: r.id,
    movementType: r.movement_type,
    direction: r.direction,
    productId: r.product_id,
    batchId: r.batch_id,
    batchCode: code,
    supplyId: r.supply_id ?? undefined,
    orderId: r.order_id ?? undefined,
    quantityDelta: Number(r.quantity_delta),
    balanceAfterBatch: Number(r.balance_after_batch),
    reason: r.reason || defaultReason,
    createdAt: r.created_at,
  };
}

function mapShortages(raw: RawOrder['shortages']): OrderShortage[] {
  return (raw ?? []).map((s) => ({
    productId: s.product_id,
    name: s.name,
    unit: s.unit,
    requiredQty: Number(s.required_qty),
    availableQty: Number(s.available_qty),
    shortageQty: Number(s.shortage_qty),
  }));
}

function mapOrder(r: RawOrder): Order {
  const shortages = mapShortages(r.shortages);
  let deductionsSummary = '';

  if (r.status === 'REJECTED') {
    deductionsSummary =
      shortages.length > 0
        ? `Дефицит: ${shortages
            .map((s) => `${s.name} (${s.availableQty}/${s.requiredQty} ${unitRu(s.unit)})`)
            .join(', ')}`
        : 'Отклонён из-за нехватки ингредиентов';
  } else if (r.consumption && r.consumption.length > 0) {
    deductionsSummary = r.consumption
      .slice(0, 3)
      .map((c) => {
        const bList = c.batches
          .map((b) => `${normalizeBatchCode(b.batch_code)} (-${b.quantity} ${unitRu(c.unit)})`)
          .join(', ');
        return `${c.name.split(' ')[0]} ${bList}`;
      })
      .join('; ');
  } else {
    deductionsSummary = r.items.map((i) => `${i.dish_name} ×${i.quantity}`).join(', ');
  }

  return {
    id: r.id,
    orderNumber: normalizeOrderCode(r.order_number),
    status: r.status,
    items: r.items.map((i) => ({ dishId: i.dish_id, quantity: i.quantity })),
    totalPrice: Number(r.total_amount),
    deductionsSummary,
    shortages: shortages.length > 0 ? shortages : undefined,
    createdAt: r.created_at,
  };
}

function toBackendPeriod(period: AnalyticsPeriod): 'shift' | 'day' | 'week' {
  if (period === 'shift') return 'shift';
  if (period === 'day') return 'day';
  return 'week';
}

interface RawUser {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
}

function mapUser(u: RawUser): AuthUser {
  return {
    id: u.id,
    username: u.username,
    fullName: u.full_name,
    role: u.role,
    isActive: u.is_active,
  };
}

export const apiClient = {
  login: async (username: string, password: string): Promise<{ token: string; user: AuthUser }> => {
    const raw = await request<{ access_token: string; user: RawUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(raw.access_token);
    return { token: raw.access_token, user: mapUser(raw.user) };
  },

  getMe: async (): Promise<AuthUser> => {
    const raw = await request<RawUser>('/auth/me');
    return mapUser(raw);
  },

  getUsers: async (): Promise<AuthUser[]> => {
    const rows = await request<RawUser[]>('/auth/users');
    return rows.map(mapUser);
  },

  createUser: async (payload: {
    username: string;
    fullName: string;
    password: string;
    role: UserRole;
  }): Promise<AuthUser> => {
    const raw = await request<RawUser>('/auth/users', {
      method: 'POST',
      body: JSON.stringify({
        username: payload.username,
        full_name: payload.fullName,
        password: payload.password,
        role: payload.role,
      }),
    });
    return mapUser(raw);
  },

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ status: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    }),

  resetUserPassword: (userId: string, newPassword: string) =>
    request<{ status: string }>(`/auth/users/${userId}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ new_password: newPassword }),
    }),

  updateMe: async (fullName: string): Promise<AuthUser> => {
    const raw = await request<RawUser>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ full_name: fullName }),
    });
    return mapUser(raw);
  },

  updateUser: async (
    userId: string,
    payload: { fullName?: string; role?: UserRole; isActive?: boolean }
  ): Promise<AuthUser> => {
    const body: Record<string, unknown> = {};
    if (payload.fullName !== undefined) body.full_name = payload.fullName;
    if (payload.role !== undefined) body.role = payload.role;
    if (payload.isActive !== undefined) body.is_active = payload.isActive;
    const raw = await request<RawUser>(`/auth/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return mapUser(raw);
  },

  deleteUser: (userId: string) =>
    request<{ status: string }>(`/auth/users/${userId}`, {
      method: 'DELETE',
    }),

  getHealth: () => request<{ status: string; time: string }>('/health'),

  getProducts: async (): Promise<Product[]> => {
    const raw = await request<RawProduct[]>('/products');
    return raw.map(mapProduct);
  },

  createProduct: async (p: Omit<Product, 'id'>): Promise<Product> => {
    const raw = await request<RawProduct>('/products', {
      method: 'POST',
      body: JSON.stringify({
        sku: p.sku,
        name: p.name,
        category: p.category,
        unit: p.unit,
        default_shelf_life_hours: p.defaultShelfLifeHours,
        expiry_warning_hours: p.expiryWarningHours,
        min_stock_threshold: p.minStockThreshold,
      }),
    });
    return mapProduct(raw);
  },

  getDishes: async (): Promise<Dish[]> => {
    const raw = await request<RawDish[]>('/dishes');
    return raw.map(mapDish);
  },

  createDish: async (dish: Omit<Dish, 'id'>): Promise<Dish> => {
    const raw = await request<RawDish>('/dishes', {
      method: 'POST',
      body: JSON.stringify({
        name: dish.name,
        description: dish.description ?? null,
        price: dish.price,
        is_active: dish.isActive,
        ingredients: dish.ingredients.map((i) => ({
          product_id: i.productId,
          quantity: i.quantity,
        })),
      }),
    });
    return mapDish(raw);
  },

  updateDish: async (dish: Dish): Promise<Dish> => {
    const raw = await request<RawDish>(`/dishes/${dish.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: dish.name,
        description: dish.description ?? null,
        price: dish.price,
        is_active: dish.isActive,
        ingredients: dish.ingredients.map((i) => ({
          product_id: i.productId,
          quantity: i.quantity,
        })),
      }),
    });
    return mapDish(raw);
  },

  getSupplies: async (): Promise<Supply[]> => {
    const page = await request<RawPage<RawSupply>>('/supplies?limit=200');
    return page.items.map(mapSupply);
  },

  createSupply: async (payload: {
    supplyNumber: string;
    supplierName: string;
    items: SupplyItemInput[];
  }): Promise<Supply> => {
    const raw = await request<RawSupply>('/supplies', {
      method: 'POST',
      body: JSON.stringify({
        supply_number: payload.supplyNumber || null,
        supplier_name: payload.supplierName || null,
        items: payload.items.map((item) => ({
          product_id: item.productId,
          quantity: item.quantity,
          shelf_life_hours: item.shelfLifeHours ?? null,
          expires_at: item.expiresAt ?? null,
        })),
      }),
    });
    return mapSupply(raw);
  },

  getBatches: async (supplyNumberById: Map<string, string>): Promise<Batch[]> => {
    const page = await request<RawPage<RawBatch>>('/inventory/batches?include_closed=true&limit=500');
    return page.items.map((b) => mapBatch(b, supplyNumberById));
  },

  getMovements: async (): Promise<InventoryMovement[]> => {
    const page = await request<RawPage<RawMovement>>('/inventory/movements?limit=200');
    return page.items.map(mapMovement);
  },

  getOrders: async (): Promise<Order[]> => {
    const page = await request<RawPage<RawOrder>>('/orders?limit=200');
    return page.items.map(mapOrder);
  },

  createOrder: async (items: OrderItemInput[]): Promise<{ ok: boolean; order: Order }> => {
    const res = await fetch(`${BASE_URL}/api/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: items.map((i) => ({ dish_id: i.dishId, quantity: i.quantity })),
      }),
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (res.status === 409) {
      const shortages = mapShortages(data?.shortages);
      return {
        ok: false,
        order: {
          id: data?.order_id || `rej-${Date.now()}`,
          orderNumber: normalizeOrderCode(data?.order_number || '#ORD-ERR'),
          status: 'REJECTED',
          items,
          totalPrice: 0,
          deductionsSummary:
            shortages.length > 0
              ? `Дефицит: ${shortages
                  .map((s) => `${s.name} (${s.availableQty}/${s.requiredQty} ${unitRu(s.unit)})`)
                  .join(', ')}`
              : data?.detail || 'Дефицит ингредиентов',
          shortages,
          createdAt: new Date().toISOString(),
        },
      };
    }

    if (!res.ok) {
      throw new ApiError(res.status, data?.detail || `HTTP ${res.status}`, data);
    }

    return { ok: true, order: mapOrder(data as RawOrder) };
  },

  writeOffBatch: async (payload: { batchId: string; quantity: number; reason: string }) => {
    return request<{ total_written_off: number }>('/inventory/write-off', {
      method: 'POST',
      body: JSON.stringify({
        batch_id: payload.batchId,
        quantity: payload.quantity,
        reason: payload.reason,
      }),
    });
  },

  getAnalyticsWriteOffs: async (period: AnalyticsPeriod): Promise<LiveWriteOffAnalytics> => {
    const params =
      period === 'month' ? 'hours=720&period=week' : `period=${toBackendPeriod(period)}`;
    const raw = await request<{
      period: string;
      total_expiry_qty: number;
      total_manual_qty: number;
      top_losses: {
        product_id: string;
        name: string;
        unit: Unit;
        received_qty: number;
        expiry_written_off_qty: number;
        manual_written_off_qty: number;
        total_written_off_qty: number;
        written_off_percent: number | null;
      }[];
    }>(`/analytics/write-offs?${params}`);

    return {
      period: raw.period,
      totalExpiryQty: Number(raw.total_expiry_qty),
      totalManualQty: Number(raw.total_manual_qty),
      topLosses: raw.top_losses.map((l) => ({
        productId: l.product_id,
        name: l.name,
        unit: l.unit,
        receivedQty: Number(l.received_qty),
        expiryWrittenOffQty: Number(l.expiry_written_off_qty),
        manualWrittenOffQty: Number(l.manual_written_off_qty),
        totalWrittenOffQty: Number(l.total_written_off_qty),
        writtenOffPercent: l.written_off_percent,
      })),
    };
  },

  getAnalyticsShortages: async (period: AnalyticsPeriod): Promise<LiveShortageAnalytics> => {
    const params =
      period === 'month' ? 'hours=720&period=week' : `period=${toBackendPeriod(period)}`;
    const raw = await request<{
      period: string;
      rejected_orders: number;
      total_orders: number;
      items: {
        product_id: string;
        name: string;
        unit: Unit;
        rejections: number;
        total_shortage_qty: number;
        in_deficit_now: boolean;
      }[];
    }>(`/analytics/shortages?${params}`);

    return {
      period: raw.period,
      rejectedOrders: raw.rejected_orders,
      totalOrders: raw.total_orders,
      items: raw.items.map((i) => ({
        productId: i.product_id,
        name: i.name,
        unit: i.unit,
        rejections: i.rejections,
        totalShortageQty: Number(i.total_shortage_qty),
        inDeficitNow: i.in_deficit_now,
      })),
    };
  },

  getAnalyticsForecast: async (): Promise<LiveForecastOut> => {
    const raw = await request<{
      generated_at: string;
      window_hours: number;
      ingredients: {
        product_id: string;
        name: string;
        unit: Unit;
        available_qty: number;
        consumption_per_hour: number;
        hours_until_stockout: number | null;
        limited_by_expiry: boolean;
      }[];
    }>('/analytics/forecast?window_hours=4');

    return {
      generatedAt: raw.generated_at,
      windowHours: raw.window_hours,
      ingredients: raw.ingredients.map((i) => ({
        productId: i.product_id,
        name: i.name,
        unit: i.unit,
        availableQty: Number(i.available_qty),
        consumptionPerHour: Number(i.consumption_per_hour),
        hoursUntilStockout: i.hours_until_stockout,
        limitedByExpiry: i.limited_by_expiry,
      })),
    };
  },

  getSimulatorStatus: async (): Promise<BackendSimulatorStatus> => {
    const raw = await request<{
      running: boolean;
      steps_done: number;
      orders_created: number;
      orders_rejected: number;
      supplies_created: number;
      virtual_now: string;
      config: { step_minutes: number; interval_seconds: number };
    }>('/simulator/status');

    return {
      running: raw.running,
      stepsDone: raw.steps_done,
      ordersCreated: raw.orders_created,
      ordersRejected: raw.orders_rejected,
      suppliesCreated: raw.supplies_created,
      virtualNow: raw.virtual_now,
      stepMinutes: raw.config.step_minutes,
      intervalSeconds: raw.config.interval_seconds,
    };
  },

  startSimulator: async (stepMinutes: number, intervalSeconds = 4.0) => {
    return request('/simulator/start', {
      method: 'POST',
      body: JSON.stringify({
        interval_seconds: intervalSeconds,
        step_minutes: stepMinutes,
        orders_min: 1,
        orders_max: 3,
        supplies_enabled: true,
      }),
    });
  },

  stopSimulator: () => request('/simulator/stop', { method: 'POST' }),

  stepSimulator: (stepMinutes?: number) =>
    request('/simulator/step', {
      method: 'POST',
      body: JSON.stringify(stepMinutes !== undefined ? { step_minutes: stepMinutes } : {}),
    }),

  subscribeEvents: (
    onEvent: (type: string, data: Record<string, unknown> | null) => void,
    onStatusChange?: (status: 'online' | 'offline') => void
  ): (() => void) => {
    if (USE_MOCKS || typeof EventSource === 'undefined') {
      return () => {};
    }
    const token = getAuthToken();
    if (!token) {
      return () => {};
    }
    const source = new EventSource(`${BASE_URL}/api/v1/events?token=${encodeURIComponent(token)}`);
    source.onopen = () => onStatusChange?.('online');
    source.onerror = () => onStatusChange?.('offline');

    const events = [
      'stock.updated',
      'batch.expiring',
      'batch.expired',
      'stoplist.updated',
      'hot_offers.updated',
      'order.created',
      'order.rejected',
    ];
    events.forEach((evt) => {
      source.addEventListener(evt, (e) => {
        onStatusChange?.('online');
        try {
          const parsed = JSON.parse((e as MessageEvent).data);
          onEvent(evt, (parsed?.data ?? parsed ?? null) as Record<string, unknown> | null);
        } catch {
          onEvent(evt, null);
        }
      });
    });
    return () => source.close();
  },
};
