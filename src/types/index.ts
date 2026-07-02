// ═══════════════════════════════════════════════════════════════
//  БУРҶИ БОХТАР Низом — Полная типизация v3
// ═══════════════════════════════════════════════════════════════

export type Currency = "TJS" | "USD" | "RUB";
export type AptStatus = "free" | "res" | "sold";
export type TransactionType = "cash" | "barter" | "installment";

// ── PROJECT ──────────────────────────────────────────────────
export interface Project {
  id: number;
  name: string;
  location: string;
  floors: number;
  sections: number;
  blocks: number;
  blockNames?: string[];
  icon: string;
  status: "active" | "archived";
  pricePerSqm: number;
  minArea: number;
  maxArea: number;
  createdAt: string;
  photoFacade?: string;
  photoFloorPlan?: string;
  description?: string;
  completionDate?: string;
  aptLayout?: AptLayoutCell[];
  // Contract customisation
  contractNotes?: string;    // extra clauses appended to contract
  penaltyRate?: number;      // % per month (default 0.1)
  repName?: string;          // company representative name for signing
  // Material tracking per project
  materialLedger?: ProjectMaterialEntry[];
}

export interface AptLayoutCell {
  floor: number;
  section: number;
  block: number;
  rooms: number;
  area: number;
  pricePerSqm?: number;
  label?: string;
}

// Materials sent to / used on a project
export interface ProjectMaterialEntry {
  id: string;
  stockItemId: string;
  itemName: string;
  qty: number;
  unit: string;
  pricePerUnit: number;
  totalCost: number;
  date: string;
  sentBy: string;
  note?: string;
  // Who pays for this material
  payer: "company" | "client";
  linkedAptId?: string;
}

// ── APARTMENT ────────────────────────────────────────────────
export interface Apartment {
  id: string;
  projectId: number;
  number: number;
  floor: number;
  section: number;
  block: number;
  area: number;
  rooms: number;
  pricePerSqm: number;
  status: AptStatus;
  contractCurrency: Currency;
  client?: string;
  clientPassport?: string;
  clientPhone?: string;
  clientAddress?: string;
  contractId?: string;
  contractDate?: string;
  transactionType?: TransactionType;
  previousOwners?: PreviousOwner[];
  barterDetails?: BarterDetails;
  floorPlan?: string;       // base64 image of this apartment's floor plan
  aptPhoto?: string;        // base64 photo of the apartment
  livingArea?: number;      // жилая площадь, м²
  kitchenArea?: number;     // площадь кухни, м²
  balconyArea?: number;     // площадь балкона, м²
  loggiaArea?: number;      // площадь лоджии, м²
}

export interface PreviousOwner {
  name: string;
  phone?: string;
  fromDate: string;
  toDate: string;
  reason: string;
  salePrice: number;
  currency: Currency;
}

export interface BarterDetails {
  description: string;
  estimatedValue: number;
  currency: Currency;
  notes?: string;
}

// ── PAYMENT / CONTRACT ───────────────────────────────────────
export interface Payment {
  id: number;
  aptId: string;
  label: string;
  date: string;
  sumTJS: number;
  sumOrig: number;
  currency: Currency;
  rate: number;
  method: string;
  createdBy: string;
  receiptNumber?: string;
  createdAt?: string;
}

export interface Contract {
  id: string;
  aptId: string;
  projectId: number;
  clientName: string;
  clientDob?: string;
  clientPassport?: string;
  clientPassportOrg?: string;
  clientPassportDate?: string;
  clientPhone?: string;
  clientAddress?: string;
  currency: Currency;
  usdRate: number;
  rubRate: number;
  paymentType: string;
  downPaymentPct: number;
  installmentMonths: number;
  contractDate: string;
  deliveryDate: string;
  totalTJS: number;
  totalDisplay: number;
  currencyLabel: string;
  currencyCode: string;
  status: string;
}

// ── WAREHOUSE (АНБОР) ────────────────────────────────────────
export type StockCategory =
  | "concrete_raw"   // сырьё для бетона
  | "windows"        // ПВХ окна и комплектующие
  | "metal"          // арматура, профнастил
  | "wood"           // доски, брёвна
  | "construction"   // кирпич, блоки
  | "finish"         // кафель, краска, утеплитель
  | "electrical"     // кабель, щиты
  | "plumbing"       // трубы, фитинги
  | "equipment"      // расходники оборудования
  | "other";

export interface StockItem {
  id: string;
  name: string;
  icon: string;
  category: StockCategory;
  unit: string;
  currentQty: number;
  minQty: number;
  pricePerUnit: number;
  supplierId?: string;
  lastUpdated: string;
  productionMaterialId?: string; // link to production material
  windowType?: string;
}

export interface StockMovement {
  id: string;
  itemId: string;
  type: "in" | "out" | "adjust" | "production" | "project_send";
  qty: number;
  date: string;
  reason: string;
  projectId?: number;
  batchId?: string;
  createdBy: string;
  supplierId?: string;
  totalCost?: number;
  receiptNumber?: string;
  paymentStatus?: "paid" | "debt" | "advance";
  paidAmount?: number;
  debtNote?: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  categories: string[];
  totalOrders: number;
  totalSum: number;
  rating: number;
  notes?: string;
}

// ── PRODUCTION (ИСТЕҲСОЛОТ) ──────────────────────────────────
export interface RawMaterial {
  id: string;
  name: string;
  unit: string;
  icon: string;
  currentStock: number;
  minStock: number;
  pricePerUnit: number;
  supplierId?: string;
  category: string;
}

export interface ProductionBatch {
  id: string;
  batchNumber: string;
  date: string;
  productType: string;
  volumeM3: number;
  status: "planned" | "in_progress" | "done" | "shipped" | "partial";
  destination?: string;
  destinationType?: "project" | "client" | "stock";
  clientName?: string;
  materials: { materialId: string; qty: number }[];
  pricePerM3: number;
  driverName?: string;
  notes?: string;
  trips?: ProductionTrip[];
}

export interface ProductionTrip {
  id: string;
  tripNum: number;
  vol: number;
  driver: string;
  plate: string;
  date: string;
  notes?: string;
}

export interface Shipment {
  id: string;
  batchId: string;
  date: string;
  volumeM3: number;
  destination: string;
  destinationType: string;
  driverName?: string;
  truckPlate?: string;
  pricePerM3: number;
  totalSum: number;
  status: string;
}

export interface ConcreteRecipe {
  id: string;
  grade: string;
  cement: number;
  sand: number;
  gravel: number;
  water: number;
  additive: number;
  notes?: string;
}

// ── FINANCE (МОЛИЯ) ──────────────────────────────────────────
export type TxCategory =
  | "sales" | "production" | "purchase" | "materials" | "salaries"
  | "transport" | "utilities" | "admin" | "agent" | "other";

// Payment status for purchases
export type PaymentStatus = "paid" | "debt" | "advance" | "partial";

// Supplier debt/credit record
export interface SupplierDebt {
  id: string;
  supplierId: string;
  supplierName: string;
  date: string;
  dueDate?: string;
  amount: number;
  paidAmount: number;
  status: PaymentStatus;
  description: string;
  stockMovementId?: string; // linked stock movement
  createdBy: string;
}

export interface FinanceTx {
  id: string;
  date: string;
  type: "income" | "expense";
  category: TxCategory;
  amount: number;
  currency: Currency;
  amountTJS: number;
  description: string;
  projectId?: number;
  createdBy: string;
  method?: string;
  // Links to other modules
  linkedInvoiceId?: string;
  linkedBatchId?: string;
  linkedStockMovementId?: string;
  linkedSalaryId?: string;
}

// ── EMPLOYEES & SALARY ───────────────────────────────────────
export type Department = "office" | "production" | "construction" | "management" | "security";

export interface Employee {
  id: string;
  name: string;
  position: string;
  department: Department;
  salaryType: "fixed" | "hourly" | "piecework";
  salaryAmount: number;
  phone?: string;
  hireDate: string;
  isActive: boolean;
  bankAccount?: string;
  passportId?: string;
}

export interface SalaryPayment {
  id: string;
  employeeId: string;
  month: string;          // "2026-03"
  baseAmount: number;
  bonus: number;
  deductions: number;
  netAmount: number;
  isPaid: boolean;
  paidDate?: string;
  notes?: string;
  createdBy: string;
}

// ── INVOICES (Счёт-фактура) ──────────────────────────────────
export interface Invoice {
  id: string;
  number: string;
  type: "incoming" | "outgoing";
  supplierName: string;
  supplierId?: string;
  date: string;
  dueDate: string;
  items: InvoiceItem[];
  totalAmount: number;
  paidAmount: number;
  status: "draft" | "sent" | "partial" | "paid" | "overdue";
  projectId?: number;
  notes?: string;
  createdBy: string;
}

export interface InvoiceItem {
  id: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
  total: number;
}

// ── BUDGET ───────────────────────────────────────────────────
export interface BudgetItem {
  id: string;
  year: number;
  month: number;           // 1-12, 0 = annual
  category: TxCategory;
  projectId?: number;
  planned: number;
  notes?: string;
}

// ── TAXES ────────────────────────────────────────────────────
export interface TaxRecord {
  id: string;
  type: "income_tax" | "vat" | "salary_tax" | "property_tax" | "other";
  name: string;
  period: string;
  amount: number;
  dueDate: string;
  isPaid: boolean;
  paidDate?: string;
  paidAmount?: number;
  notes?: string;
}

// ── TASKS / LOG ──────────────────────────────────────────────
export type TaskPriority = "low" | "normal" | "high" | "urgent";
export type TaskStatus   = "todo" | "in_progress" | "done";

export interface Task {
  id: string;
  title: string;
  assigneeId: string;
  assigneeName: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  module: string;
  projectId?: number;
  createdAt: string;
  description?: string;
}

export interface LogEntry {
  id: string;
  action: string;
  detail: string;
  module: string;
  userId: string;
  userName: string;
  timestamp: string;
  color?: string;
}

// ── USERS ────────────────────────────────────────────────────
export interface User {
  id: string;
  name: string;
  initials: string;
  role: string;
  email: string;
  phone?: string;
  accessProjects: number[];
  canEdit: boolean;
  canDeletePayments: boolean;
  canViewReports: boolean;
  canManageUsers: boolean;
  online: boolean;
  createdAt: string;
}
