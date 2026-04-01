// ═══════════════════════════════════════════════════════════════
//  БУРҶИ БОХТАР Низом — Начальные данные (без рандомных записей)
// ═══════════════════════════════════════════════════════════════
import type {
  Project, StockItem, Supplier, FinanceTx,
  Task, ConcreteRecipe, ProductionBatch, RawMaterial,
} from "@/types";

// ── Пользователи создаются в authStore.ts ──────────────────────
export const INITIAL_USERS: any[] = [];

// ── Проекты — пустые, создаёт администратор ───────────────────
export const INITIAL_PROJECTS: Project[] = [];

// ── Склад — базовые позиции ────────────────────────────────────
export const INITIAL_STOCK: StockItem[] = [
  // Сырьё для бетона
  { id:"m1", name:"Цемент М500",       icon:"🏔", category:"concrete_raw", unit:"т",   currentQty:0, minQty:20, pricePerUnit:620,  lastUpdated:"2026-01-01", productionMaterialId:"m1" },
  { id:"m2", name:"Қум",               icon:"⛱", category:"concrete_raw", unit:"т",   currentQty:0, minQty:30, pricePerUnit:85,   lastUpdated:"2026-01-01", productionMaterialId:"m2" },
  { id:"m3", name:"Шағал",             icon:"🪨", category:"concrete_raw", unit:"т",   currentQty:0, minQty:25, pricePerUnit:120,  lastUpdated:"2026-01-01", productionMaterialId:"m3" },
  { id:"m4", name:"Пластификатор",     icon:"🧪", category:"concrete_raw", unit:"кг",  currentQty:0, minQty:0,  pricePerUnit:45,   lastUpdated:"2026-01-01", productionMaterialId:"m4" },
  { id:"m5", name:"Об (техникӣ)",      icon:"💧", category:"concrete_raw", unit:"м³",  currentQty:0, minQty:0,  pricePerUnit:0,    lastUpdated:"2026-01-01" },
  // Тирезаҳо
  { id:"w1", name:"Тиреза ПВХ 60-серия 1200×1400", icon:"🪟", category:"windows", unit:"дона", currentQty:0, minQty:5, pricePerUnit:1850, lastUpdated:"2026-01-01" },
  { id:"w2", name:"Тиреза ПВХ 70-серия 1500×1800", icon:"🪟", category:"windows", unit:"дона", currentQty:0, minQty:5, pricePerUnit:2400, lastUpdated:"2026-01-01" },
  { id:"w3", name:"Профили ПВХ 60-серия",           icon:"📏", category:"windows", unit:"м",    currentQty:0, minQty:50, pricePerUnit:38,  lastUpdated:"2026-01-01" },
  { id:"w4", name:"Стеклопакет 4-16-4",             icon:"🔷", category:"windows", unit:"м²",   currentQty:0, minQty:20, pricePerUnit:420, lastUpdated:"2026-01-01" },
  { id:"w5", name:"Фурнитура Roto/Maco",             icon:"⚙️", category:"windows", unit:"дона", currentQty:0, minQty:10, pricePerUnit:285, lastUpdated:"2026-01-01" },
  // Металл
  { id:"st1", name:"Арматура Ø12", icon:"🔩", category:"metal", unit:"т",  currentQty:0, minQty:3, pricePerUnit:8200, lastUpdated:"2026-01-01" },
  { id:"st2", name:"Арматура Ø16", icon:"🔩", category:"metal", unit:"т",  currentQty:0, minQty:2, pricePerUnit:8500, lastUpdated:"2026-01-01" },
  { id:"st3", name:"Профнастил",   icon:"🏗", category:"metal", unit:"м²", currentQty:0, minQty:0, pricePerUnit:55,   lastUpdated:"2026-01-01" },
  // Таъмир
  { id:"st4", name:"Плитка кафель",  icon:"🟦", category:"finish", unit:"м²", currentQty:0, minQty:0, pricePerUnit:85, lastUpdated:"2026-01-01" },
  { id:"st5", name:"Краска фасадная",icon:"🪣", category:"finish", unit:"кг", currentQty:0, minQty:0, pricePerUnit:28, lastUpdated:"2026-01-01" },
  // Барқ
  { id:"st6", name:"Кабель ВВГ 3×2.5", icon:"🔌", category:"electrical", unit:"м", currentQty:0, minQty:0, pricePerUnit:4.2, lastUpdated:"2026-01-01" },
  // Лӯла
  { id:"st7", name:"Труба ПВХ Ø110", icon:"🔵", category:"plumbing", unit:"м", currentQty:0, minQty:0, pricePerUnit:18, lastUpdated:"2026-01-01" },
];

// ── Ашёи хоми истеҳсолот (legacy, синк бо склад) ──────────────
export const INITIAL_MATERIALS: RawMaterial[] = [
  { id:"m1", name:"Цемент М500",  unit:"т",  icon:"🏔", currentStock:0, minStock:20, pricePerUnit:620, category:"concrete_raw" },
  { id:"m2", name:"Қум",          unit:"т",  icon:"⛱", currentStock:0, minStock:30, pricePerUnit:85,  category:"concrete_raw" },
  { id:"m3", name:"Шағал",        unit:"т",  icon:"🪨", currentStock:0, minStock:25, pricePerUnit:120, category:"concrete_raw" },
  { id:"m4", name:"Пластификатор",unit:"кг", icon:"🧪", currentStock:0, minStock:0,  pricePerUnit:45,  category:"concrete_raw" },
];

// ── Таъминкорон ────────────────────────────────────────────────
export const INITIAL_SUPPLIERS: Supplier[] = [
  { id:"s1", name:"Алиф-Металл",    phone:"+992 44 600-11-22", categories:["metal","concrete_raw"], totalOrders:0, totalSum:0, rating:5 },
  { id:"s2", name:"ТаджикПесок",    phone:"+992 44 600-33-44", categories:["concrete_raw"],         totalOrders:0, totalSum:0, rating:4 },
  { id:"s3", name:"ПВХ Профил-Осиё",phone:"+992 44 601-33-44", categories:["windows"],               totalOrders:0, totalSum:0, rating:5 },
  { id:"s4", name:"ОтделкаПлюс",    phone:"+992 44 600-99-00", categories:["finish"],                totalOrders:0, totalSum:0, rating:4 },
  { id:"s5", name:"ЭлектроДуш",     phone:"+992 44 601-11-22", categories:["electrical","plumbing"], totalOrders:0, totalSum:0, rating:3 },
];

// ── Рецептҳои бетон ────────────────────────────────────────────
export const INITIAL_RECIPES: ConcreteRecipe[] = [
  { id:"r1", grade:"М200", cement:280, sand:800,  gravel:1050, water:190, additive:0 },
  { id:"r2", grade:"М300", cement:350, sand:700,  gravel:1100, water:185, additive:0 },
  { id:"r3", grade:"М400", cement:420, sand:650,  gravel:1150, water:180, additive:0 },
  { id:"r4", grade:"М500", cement:500, sand:600,  gravel:1200, water:175, additive:0 },
];

// ── Партияҳо — пустые ─────────────────────────────────────────
export const INITIAL_BATCHES: ProductionBatch[] = [];

// ── Финансы — пустые ──────────────────────────────────────────
export const INITIAL_FINANCE: FinanceTx[] = [];

// ── Вазифаҳо — пустые ─────────────────────────────────────────
export const INITIAL_TASKS: Task[] = [];
