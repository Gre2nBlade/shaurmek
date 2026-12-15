import type {
  Batch,
  Dish,
  InventoryMovement,
  InventorySummaryItem,
  Order,
  OrderItemInput,
  Product,
  ReorderSuggestion,
  Supply,
  SupplyItemInput,
} from '../types/inventory';

const BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== 'false';

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}/api/v1${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new ApiError(res.status, data?.detail || `HTTP ${res.status}`, data);
  }
  return data as T;
}

export const apiClient = {
  getProducts: () => request<Product[]>('/products'),
  getDishes: () => request<Dish[]>('/dishes'),
  getInventorySummary: () => request<InventorySummaryItem[]>('/inventory/summary'),
  getBatches: () => request<Batch[]>('/inventory/batches'),
  getMovements: () => request<InventoryMovement[]>('/inventory/movements'),
  getSupplies: () => request<Supply[]>('/supplies'),
  createSupply: (payload: { supplyNumber: string; supplierName: string; items: SupplyItemInput[] }) =>
    request<Supply>('/supplies', { method: 'POST', body: JSON.stringify(payload) }),
  createOrder: (payload: { items: OrderItemInput[] }) =>
    request<Order>('/orders', { method: 'POST', body: JSON.stringify(payload) }),
  getOrders: () => request<Order[]>('/orders'),
  writeOffBatch: (payload: { batchId: string; quantity: number; reason: string }) =>
    request<{ ok: boolean }>('/inventory/write-off', { method: 'POST', body: JSON.stringify(payload) }),
  getReorderSuggestions: () => request<ReorderSuggestion[]>('/reorder-suggestions'),
  simulatorStep: (kind: 'order' | 'supply') =>
    request<{ ok: boolean }>('/simulator/step', { method: 'POST', body: JSON.stringify({ kind }) }),

  subscribeEvents: (onEvent: (type: string, data: unknown) => void): (() => void) => {
    if (USE_MOCKS || typeof EventSource === 'undefined') {
      return () => {};
    }
    const source = new EventSource(`${BASE_URL}/api/v1/events`);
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
        try {
          onEvent(evt, JSON.parse((e as MessageEvent).data));
        } catch {
          onEvent(evt, null);
        }
      });
    });
    return () => source.close();
  },
};
