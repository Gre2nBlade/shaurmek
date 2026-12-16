export type Unit = 'g' | 'ml' | 'pcs';

export type ProductCategory = 'MEAT' | 'VEGETABLES' | 'SAUCES' | 'BAKERY' | 'ADDONS';

export type BatchStatus = 'ACTIVE' | 'DEPLETED' | 'EXPIRED';

export type FreshnessLevel = 'FRESH' | 'EXPIRING_SOON' | 'CRITICAL' | 'EXPIRED' | 'DEPLETED';

export type MovementType =
  | 'SUPPLY_IN'
  | 'ORDER_OUT'
  | 'EXPIRY_WRITEOFF'
  | 'MANUAL_WRITEOFF'
  | 'ADJUSTMENT';

export type AnalyticsPeriod = 'shift' | 'day' | 'week' | 'month';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  unit: Unit;
  defaultShelfLifeHours: number;
  expiryWarningHours: number;
  minStockThreshold: number;
}

export interface DishIngredient {
  productId: string;
  quantity: number;
}

export interface Dish {
  id: string;
  name: string;
  description?: string;
  price: number;
  isActive: boolean;
  imageUrl?: string;
  ingredients: DishIngredient[];
}

export interface SupplyItemInput {
  productId: string;
  quantity: number;
  shelfLifeHours?: number;
  expiresAt?: string;
}

export interface Supply {
  id: string;
  supplyNumber: string;
  supplierName: string;
  receivedAt: string;
  batchIds: string[];
}

export interface Batch {
  id: string;
  code?: string;
  supplyId: string;
  supplyNumber: string;
  productId: string;
  initialQty: number;
  remainingQty: number;
  expiredQty?: number;
  receivedAt: string;
  expiresAt: string;
  status: BatchStatus;
}

export interface OrderItemInput {
  dishId: string;
  quantity: number;
}

export interface OrderShortage {
  productId: string;
  name: string;
  unit: Unit;
  requiredQty: number;
  availableQty: number;
  shortageQty: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: 'COMPLETED' | 'REJECTED';
  items: OrderItemInput[];
  totalPrice: number;
  deductionsSummary: string;
  shortages?: OrderShortage[];
  createdAt: string;
}

export interface InventoryMovement {
  id: string;
  movementType: MovementType;
  direction: 'IN' | 'OUT';
  productId: string;
  batchId: string;
  batchCode?: string;
  supplyId?: string;
  orderId?: string;
  quantityDelta: number;
  balanceAfterBatch: number;
  reason: string;
  createdAt: string;
}

export interface ExpiryAlert {
  id: string;
  batchId: string;
  productId: string;
  level: 'WARNING' | 'CRITICAL' | 'EXPIRED';
  message: string;
  details: string;
  triggeredAt: string;
  acknowledged: boolean;
}

export interface InventorySummaryItem {
  product: Product;
  availableQty: number;
  expiringSoonQty: number;
  expiredQty: number;
  activeBatchesCount: number;
  nearestExpiresAt: string | null;
  nearestRemainingMs: number | null;
  status: 'NORMAL' | 'LOW' | 'EXPIRING' | 'OUT';
  batches: Batch[];
}

export interface HotOfferReason {
  productId: string;
  productName: string;
  batchId: string;
  batchCode?: string;
  remainingMs: number;
  atRiskQty: number;
  recipeQty: number;
  unit: Unit;
}

export interface DishAvailability {
  dish: Dish;
  maxServings: number;
  inStoplist: boolean;
  missingIngredients: OrderShortage[];
  limitingIngredient: {
    name: string;
    availableQty: number;
    unit: Unit;
    maxServings: number;
  } | null;
  isHot: boolean;
  hotScore: number;
  hotReasons: HotOfferReason[];
}

export interface ReorderSuggestion {
  product: Product;
  availableQty: number;
  recommendedQty: number;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  label: string;
  blockedDishesCount: number;
}

export interface ToastItem {
  id: string;
  variant: 'success' | 'error' | 'warning';
  message: string;
}

export interface LiveWriteOffStat {
  productId: string;
  name: string;
  unit: Unit;
  receivedQty: number;
  expiryWrittenOffQty: number;
  manualWrittenOffQty: number;
  totalWrittenOffQty: number;
  writtenOffPercent: number | null;
}

export interface LiveWriteOffAnalytics {
  period: string;
  totalExpiryQty: number;
  totalManualQty: number;
  topLosses: LiveWriteOffStat[];
}

export interface LiveShortageStat {
  productId: string;
  name: string;
  unit: Unit;
  rejections: number;
  totalShortageQty: number;
  inDeficitNow: boolean;
}

export interface LiveShortageAnalytics {
  period: string;
  rejectedOrders: number;
  totalOrders: number;
  items: LiveShortageStat[];
}

export interface LiveIngredientForecast {
  productId: string;
  name: string;
  unit: Unit;
  availableQty: number;
  consumptionPerHour: number;
  hoursUntilStockout: number | null;
  limitedByExpiry: boolean;
}

export interface LiveForecastOut {
  generatedAt: string;
  windowHours: number;
  ingredients: LiveIngredientForecast[];
}

export type UserRole = 'MANAGER' | 'CASHIER';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface BackendSimulatorStatus {
  running: boolean;
  stepsDone: number;
  ordersCreated: number;
  ordersRejected: number;
  suppliesCreated: number;
  virtualNow: string;
  stepMinutes: number;
  intervalSeconds: number;
}
