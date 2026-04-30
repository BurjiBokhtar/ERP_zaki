"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  Project, Apartment, AptStatus, Payment, Contract, Currency,
  RawMaterial, ProductionBatch, Shipment, ConcreteRecipe,
  StockItem, StockMovement, Supplier,
  FinanceTx, TxCategory,
  Employee, SalaryPayment,
  Invoice, BudgetItem, TaxRecord,
  Task, TaskStatus, LogEntry,
  ProjectMaterialEntry,
} from "@/types";
import {
  INITIAL_STOCK, INITIAL_MATERIALS, INITIAL_SUPPLIERS,
  INITIAL_RECIPES,
} from "./seedData";
import { genId, today } from "./utils";
import { dbUpsert, dbInsert, dbDelete, dbGetAll, dbSubscribe, isConfigured } from "./supabase";

// ─────────────────────────────────────────────────────────────
// APARTMENT BUILDER (no random data — starts empty)
// ─────────────────────────────────────────────────────────────
function buildApts(p: Project): Apartment[] {
  if (!p.aptLayout || p.aptLayout.length === 0) return [];
  // Sort: block → floor (ascending = bottom first) → section
  // This ensures apt 1 is always on the ground floor
  const sorted = [...p.aptLayout].sort((a,b) =>
    (a.block??1)-(b.block??1) || a.floor-b.floor || (a.section??1)-(b.section??1)
  );
  let num = 1;
  return sorted.map(cell => ({
    id: `${p.id}-${cell.floor}-${cell.block}-${cell.section}`,
    projectId: p.id, number: num++,
    floor: cell.floor, section: cell.section, block: cell.block,
    area: cell.area, rooms: cell.rooms,
    pricePerSqm: cell.pricePerSqm ?? p.pricePerSqm,
    status: "free" as AptStatus, contractCurrency: "TJS" as Currency,
    previousOwners: [],
  }));
}

// ─────────────────────────────────────────────────────────────
// STORE INTERFACE
// ─────────────────────────────────────────────────────────────
interface ErpStore {
  _dbLoaded: boolean;
  _loading: boolean;

  // Settings
  usdRate: number;
  rubRate: number;
  setRates: (usd: number, rub: number) => void;
  initialBalance: { cash: number; card: number };
  setInitialBalance: (cash: number, card: number) => void;

  // Logs
  logs: LogEntry[];
  addLog: (l: Omit<LogEntry, "id"|"timestamp">) => void;

  // Projects
  projects: Project[];
  aptsByProject: Record<number, Apartment[]>;
  getApts: (pid: number) => Apartment[];
  addProject: (p: Omit<Project,"id"|"createdAt">) => void;
  updateProject: (id: number, fields: Partial<Project>) => void;
  archiveProject: (id: number) => void;
  restoreProject: (id: number) => void;
  deleteProject: (id: number) => void;
  saveAptLayout: (pid: number, layout: any[]) => void;

  // Apartments
  updateApt: (id: string, fields: Partial<Apartment>) => void;
  removeApt: (aptId: string, pid: number) => void;
  addApt: (apt: Omit<Apartment,"id">) => void;
  reassignOwner: (aptId: string, newName: string, newPhone: string, reason: string, price: number, cur: Currency) => void;

  // Payments
  payments: Record<string, Payment[]>;
  addPayment: (p: Omit<Payment,"id"|"receiptNumber"|"createdAt">) => Payment;
  editPayment: (aptId: string, payId: number, fields: Partial<Payment>) => void;
  deletePayment: (aptId: string, payId: number) => void;

  // Contracts
  contracts: Record<string, Contract>;
  saveContract: (c: Contract) => void;

  // Raw materials
  materials: RawMaterial[];
  updateMaterial: (id: string, fields: Partial<RawMaterial>) => void;
  addMaterialStock: (id: string, qty: number) => void;

  // Production
  batches: ProductionBatch[];
  addBatch: (b: Omit<ProductionBatch,"id">) => void;
  updateBatch: (id: string, fields: Partial<ProductionBatch>) => void;
  shipments: Shipment[];
  addShipment: (s: Omit<Shipment,"id">) => void;
  recipes: ConcreteRecipe[];
  addRecipe: (r: Omit<ConcreteRecipe,"id">) => void;
  updateRecipe: (id: string, fields: Partial<ConcreteRecipe>) => void;

  // Warehouse
  stock: StockItem[];
  stockMovements: StockMovement[];
  addStockIn: (itemId: string, qty: number, price: number, supplierId: string, note: string, date?: string, paymentStatus?: "paid"|"debt"|"advance", paidAmount?: number) => void;
  addStockOut: (itemId: string, qty: number, projectId: number|undefined, note: string) => void;
  addStockItem: (item: Omit<StockItem,"id"|"lastUpdated">) => void;
  updateStockItem: (id: string, fields: Partial<StockItem>) => void;
  deleteStockItem: (id: string) => void;

  // Suppliers
  suppliers: Supplier[];
  addSupplier: (s: Omit<Supplier,"id"|"totalOrders"|"totalSum">) => void;
  updateSupplier: (id: string, fields: Partial<Supplier>) => void;
  deleteSupplier: (id: string) => void;

  // Finance
  financeTx: FinanceTx[];
  addTx: (tx: Omit<FinanceTx,"id">) => void;
  deleteTx: (id: string) => void;
  updateTx: (id: string, fields: Partial<FinanceTx>) => void;

  // Employees
  employees: Employee[];
  salaryPayments: SalaryPayment[];
  addEmployee: (e: Omit<Employee,"id">) => void;
  updateEmployee: (id: string, fields: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;
  generateMonthlySalaries: (month: string) => void;
  paySalary: (paymentId: string) => void;
  updateSalaryPayment: (id: string, fields: Partial<SalaryPayment>) => void;

  // Invoices
  invoices: Invoice[];
  addInvoice: (inv: Omit<Invoice,"id">) => void;
  updateInvoice: (id: string, fields: Partial<Invoice>) => void;
  payInvoice: (id: string, amount: number) => void;
  deleteInvoice: (id: string) => void;

  // Budget
  budgetItems: BudgetItem[];
  setBudgetItem: (item: Omit<BudgetItem,"id">) => void;
  deleteBudgetItem: (id: string) => void;

  // Taxes
  taxRecords: TaxRecord[];
  addTaxRecord: (t: Omit<TaxRecord,"id">) => void;
  updateTaxRecord: (id: string, fields: Partial<TaxRecord>) => void;
  payTax: (id: string) => void;

  // Tasks
  tasks: Task[];
  addTask: (t: Omit<Task,"id"|"createdAt">) => void;
  updateTaskStatus: (id: string, status: TaskStatus) => void;

  // DB Sync
  loadFromDB: () => Promise<void>;
  saveInitialData: () => Promise<void>;
}

// ─────────────────────────────────────────────────────────────
// STORE
// ─────────────────────────────────────────────────────────────
export const useStore = create<ErpStore>()(
  persist(
    (set, get) => ({
      _dbLoaded: false,
      _loading: false,
      usdRate: 10.92,
      rubRate: 0.12,
      setRates: (usd, rub) => set({ usdRate:usd, rubRate:rub }),
      initialBalance: { cash:0, card:0 },
      setInitialBalance: (cash, card) => set({ initialBalance:{cash,card} }),

      // Logs
      logs: [],
      addLog: (l) => {
        const entry = {...l, id:genId(), timestamp:new Date().toISOString(),
          color: l.module==="crm"?"#22c55e":l.module==="finance"?"#8b5cf6":
                 l.module==="warehouse"?"#3b82f6":l.module==="production"?"#f59e0b":
                 l.module==="auth"?"#ec4899":"#94a3b8"
        };
        set(s=>({ logs:[entry,...s.logs.slice(0,499)] }));
        dbUpsert("logs", entry.id, entry).catch(()=>{});
      },

      // ── Projects ──────────────────────────────────────────
      projects: [],
      aptsByProject: {},
      getApts: (id) => get().aptsByProject[id] ?? [],

      addProject: (p) => {
        const existingIds = get().projects.map(x=>x.id);
        const id = existingIds.length > 0 ? Math.max(...existingIds) + 1 : 1;
        const newP = { ...p, id, blocks:p.blocks??1, status:p.status??("active" as const), createdAt:today() } as Project;
        const apts = buildApts(newP);
        // Set state first synchronously
        set(s=>({ projects:[...s.projects,newP], aptsByProject:{...s.aptsByProject,[id]:apts} }));
        // Then persist to DB async (don't block)
        dbUpsert("projects", String(id), newP).then(()=>{
          apts.forEach(a => dbUpsert("apartments", a.id, a));
        });
        get().addLog({ action:"Лоиҳаи нав", detail:p.name, module:"crm", userId:"", userName:"" });
      },

      updateProject: (id, fields) => {
        set(s=>({ projects:s.projects.map(p=>p.id===id?{...p,...fields}:p) }));
        const proj = get().projects.find(p=>p.id===id);
        if (proj) dbUpsert("projects", String(id), proj);
      },

      archiveProject: (id) => {
        set(s=>({ projects:s.projects.map(p=>p.id===id?{...p,status:"archived"}:p) }));
        const proj = get().projects.find(p=>p.id===id);
        if (proj) dbUpsert("projects", String(id), proj);
      },

      restoreProject: (id) => {
        set(s=>({ projects:s.projects.map(p=>p.id===id?{...p,status:"active"}:p) }));
        const proj = get().projects.find(p=>p.id===id);
        if (proj) dbUpsert("projects", String(id), proj);
      },

      deleteProject: (id) => {
        // Cascade: get all apartments for this project
        const apts = get().aptsByProject[id] ?? [];
        // Delete all payments for each apartment
        const newPayments = { ...get().payments };
        apts.forEach(a => {
          if (newPayments[a.id]) {
            // Delete from DB
            const pays = newPayments[a.id];
            pays.forEach(p => dbDelete("payments", `${a.id}-${p.id}`));
            delete newPayments[a.id];
          }
          // Delete contracts
          dbDelete("contracts", a.id);
          // Delete apartments
          dbDelete("apartments", a.id);
        });
        set(s=>({
          projects: s.projects.filter(p=>p.id!==id),
          aptsByProject: Object.fromEntries(Object.entries(s.aptsByProject).filter(([k])=>+k!==id)),
          payments: newPayments,
          contracts: Object.fromEntries(Object.entries(s.contracts).filter(([k])=>!apts.find(a=>a.id===k))),
        }));
        dbDelete("projects", String(id));
      },

      saveAptLayout: (pid, layout) => {
        get().updateProject(pid, { aptLayout:layout });
        const proj = { ...get().projects.find(p=>p.id===pid)!, aptLayout:layout };
        const newApts = buildApts(proj);
        set(s=>({ aptsByProject:{...s.aptsByProject,[pid]:newApts} }));
        newApts.forEach(a => dbUpsert("apartments", a.id, a));
      },

      // ── Apartments ────────────────────────────────────────
      updateApt: (id, fields) => {
        set(s=>{
          const m={...s.aptsByProject};
          for (const pid in m) m[pid]=m[pid].map(a=>a.id===id?{...a,...fields}:a);
          return {aptsByProject:m};
        });
        const apt = (Object.values(get().aptsByProject).flat() as any[]).find((a:any)=>a.id===id);
        if (apt) dbUpsert("apartments", id, apt);
      },

      removeApt: (aptId, pid) => {
        set(s=>({ aptsByProject:{...s.aptsByProject,[pid]:(s.aptsByProject[pid]??[]).filter(a=>a.id!==aptId)} }));
        dbDelete("apartments", aptId);
      },

      addApt: (apt) => {
        const id = `${apt.projectId}-${apt.floor}-${apt.block}-${apt.section}-${Date.now()}`;
        const newApt = { ...apt, id };
        set(s=>({ aptsByProject:{...s.aptsByProject,[apt.projectId]:[...(s.aptsByProject[apt.projectId]??[]),newApt]} }));
        dbUpsert("apartments", id, newApt);
      },

      reassignOwner: (aptId, newName, newPhone, reason, price, cur) => {
        set(s=>{
          const m={...s.aptsByProject};
          for (const pid in m) {
            m[pid]=m[pid].map(a=>{
              if(a.id!==aptId)return a;
              const prev=[...(a.previousOwners??[]),{name:a.client??"",phone:a.clientPhone,fromDate:a.contractDate??"",toDate:today(),reason,salePrice:price,currency:cur}];
              return {...a,client:newName,clientPhone:newPhone,previousOwners:prev};
            });
          }
          return {aptsByProject:m};
        });
        const apt=(Object.values(get().aptsByProject).flat() as any[]).find((a:any)=>a.id===aptId);
        if(apt) dbUpsert("apartments",aptId,apt);
      },

      // ── Payments ──────────────────────────────────────────
      payments: {},

      addPayment: (pay) => {
        const existing = get().payments[pay.aptId] ?? [];
        const newId = existing.length>0 ? Math.max(...existing.map(p=>p.id))+1 : 1;
        const receipt = `КВ-${Date.now().toString().slice(-8)}`;
        const newPay: Payment = { ...pay, id:newId, receiptNumber:receipt, createdAt:new Date().toISOString() };
        set(s=>({ payments:{...s.payments,[pay.aptId]:[...(s.payments[pay.aptId]??[]),newPay]} }));
        dbUpsert("payments", `${pay.aptId}-${newId}`, newPay);
        // Auto finance tx
        const apts=(Object.values(get().aptsByProject).flat() as any[]);
        const apt=apts.find((a:any)=>a.id===pay.aptId);
        const barterTag = pay.method==="Бартер" ? " [Бартер]" : "";
        get().addLog({action:"Пардохт",detail:`Кв.${apt?.number||""} · ${pay.sumTJS.toLocaleString()} TJS`,module:"crm",userId:"",userName:pay.createdBy||""});
        get().addTx({ date:today(),type:"income",category:"sales",amount:pay.sumTJS,currency:"TJS",amountTJS:pay.sumTJS,description:`Кв.${apt?.number??""} · ${apt?.client||"Харидор"}${barterTag}`,projectId:apt?.projectId,createdBy:pay.createdBy,method:pay.method });
        return newPay;
      },

      editPayment: (aptId, payId, fields) => {
        set(s=>({ payments:{...s.payments,[aptId]:(s.payments[aptId]??[]).map(p=>p.id===payId?{...p,...fields}:p)} }));
        const p=get().payments[aptId]?.find(p=>p.id===payId);
        if(p) dbUpsert("payments",`${aptId}-${payId}`,p);
      },

      deletePayment: (aptId, payId) => {
        set(s=>({ payments:{...s.payments,[aptId]:(s.payments[aptId]??[]).filter(p=>p.id!==payId)} }));
        dbDelete("payments",`${aptId}-${payId}`);
      },

      // ── Contracts ─────────────────────────────────────────
      contracts: {},
      saveContract: (c) => {
        // 1. Save contract to store
        set(s=>({ contracts:{...s.contracts,[c.aptId]:c} }));
        // 2. Update apartment status to sold + client info
        get().updateApt(c.aptId, {
          status: "sold",
          client: c.clientName,
          clientPhone: c.clientPhone,
          clientPassport: c.clientPassport,
          clientAddress: c.clientAddress,
          contractId: c.id,
          contractDate: c.contractDate,
        });
        // 3. Persist to Supabase
        dbUpsert("contracts", c.aptId, c);
        get().addLog({action:"Шартнома",detail:`Кв.${c.aptId} · ${c.clientName}`,module:"crm",userId:"",userName:c.clientName||""});
        console.log("✅ Contract saved, apt status→sold:", c.aptId);
      },

      // ── Materials ─────────────────────────────────────────
      materials: INITIAL_MATERIALS,
      updateMaterial: (id,fields) => set(s=>({ materials:s.materials.map(m=>m.id===id?{...m,...fields}:m) })),
      addMaterialStock: (id,qty) => {
        const m=get().materials.find(x=>x.id===id);
        if(m) get().updateMaterial(id,{currentStock:m.currentStock+qty});
      },

      // ── Production ────────────────────────────────────────
      batches: [],
      addBatch: (b) => {
        const batch:ProductionBatch={...b,id:genId()};
        set(s=>({batches:[batch,...s.batches]}));
        // Deduct from unified stock
        b.materials.forEach(m=>{
          const item=get().stock.find(s=>s.productionMaterialId===m.materialId);
          if(item&&item.currentQty>0){
            const deduct=Math.min(m.qty,item.currentQty);
            set(s=>({stock:s.stock.map(x=>x.id===item.id?{...x,currentQty:Math.max(0,x.currentQty-deduct),lastUpdated:today()}:x)}));
            const mv:StockMovement={id:genId(),itemId:item.id,type:"production",qty:deduct,date:today(),reason:`${b.batchNumber}`,batchId:batch.id,createdBy:"",receiptNumber:`ХБ-${Date.now().toString().slice(-6)}`};
            set(s=>({stockMovements:[mv,...s.stockMovements]}));
            dbInsert("stock_movements",mv);
            dbUpsert("stock",item.id,{...item,currentQty:Math.max(0,item.currentQty-deduct)});
          }
        });
        dbUpsert("batches",batch.id,batch);
        get().addLog({action:"Дархости нав",detail:`${b.batchNumber}`,module:"production",userId:"",userName:""});
      },
      updateBatch: (id,fields) => {
        set(s=>({batches:s.batches.map(b=>b.id===id?{...b,...fields}:b)}));
        const b=get().batches.find(x=>x.id===id);
        if(b) dbUpsert("batches",id,b);
      },
      shipments:[],
      addShipment:(s)=>{
        const ship:Shipment={...s,id:genId()};
        set(st=>({shipments:[ship,...st.shipments]}));
        get().addTx({date:s.date,type:"income",category:"production",amount:s.totalSum,currency:"TJS",amountTJS:s.totalSum,description:`${s.destination} · ${s.volumeM3}м³`,createdBy:""});
        dbUpsert("shipments",ship.id,ship);
      },
      recipes: INITIAL_RECIPES,
      addRecipe:(r)=>set(s=>({recipes:[...s.recipes,{...r,id:"r"+Date.now()}]})),
      updateRecipe:(id,fields)=>set(s=>({recipes:s.recipes.map(r=>r.id===id?{...r,...fields}:r)})),

      // ── Warehouse ─────────────────────────────────────────
      stock: INITIAL_STOCK as StockItem[],
      stockMovements: [],

      addStockIn: (itemId,qty,price,supplierId,note,date?,paymentStatus:"paid"|"debt"|"advance"="paid",paidAmount?) => {
        const item=get().stock.find(x=>x.id===itemId);
        if(!item)return;
        const newPrice=price>0?price:item.pricePerUnit;
        const txDate = date||today();
        const totalCost = qty*newPrice;
        const paid = paidAmount??totalCost;
        const updated={...item,currentQty:item.currentQty+qty,pricePerUnit:newPrice,lastUpdated:txDate,supplierId:supplierId||item.supplierId};
        set(s=>({stock:s.stock.map(x=>x.id===itemId?updated:x)}));
        const receipt=`РС-${Date.now().toString().slice(-8)}`;
        const mv:StockMovement={
          id:genId(),itemId,type:"in",qty,date:txDate,
          reason:note||"Воридот",supplierId,totalCost,
          createdBy:"",receiptNumber:receipt,
          paymentStatus,paidAmount:paid,
        };
        set(s=>({stockMovements:[mv,...s.stockMovements]}));
        if(supplierId) set(s=>({suppliers:s.suppliers.map(x=>x.id===supplierId?{...x,totalOrders:x.totalOrders+1,totalSum:x.totalSum+totalCost}:x)}));
        // Only record paid amount in finance (debt = 0 now, will be paid later)
        const financeAmt = paymentStatus==="debt" ? 0 : paymentStatus==="advance" ? paid : totalCost;
        if(financeAmt>0) get().addTx({
          date:txDate,type:"expense",category:"purchase",
          amount:financeAmt,currency:"TJS",amountTJS:financeAmt,
          description:`${item.name} ${qty}${item.unit}${paymentStatus==="advance"?" [Аванс]":""}`,
          createdBy:"",linkedStockMovementId:mv.id,
        });
        if(item.productionMaterialId) get().addMaterialStock(item.productionMaterialId,qty);
        dbUpsert("stock",itemId,updated);
        dbInsert("stock_movements",mv);
        const statusLabel = paymentStatus==="debt"?"(қарз)":paymentStatus==="advance"?"(аванс)":"";
        get().addLog({action:"Анбор: воридот",detail:`${item.name} +${qty}${item.unit} ${statusLabel}`,module:"warehouse",userId:"",userName:""});
      },

      addStockOut: (itemId,qty,projectId,note) => {
        const item=get().stock.find(x=>x.id===itemId);
        if(!item)return;
        const updated={...item,currentQty:Math.max(0,item.currentQty-qty),lastUpdated:today()};
        set(s=>({stock:s.stock.map(x=>x.id===itemId?updated:x)}));
        const receipt=`РС-${Date.now().toString().slice(-8)}`;
        const mv:StockMovement={id:genId(),itemId,type:"out",qty,date:today(),reason:note||"Хуруҷ",projectId,totalCost:qty*item.pricePerUnit,createdBy:"",receiptNumber:receipt};
        set(s=>({stockMovements:[mv,...s.stockMovements]}));
        dbUpsert("stock",itemId,updated);
        dbInsert("stock_movements",mv);
      },

      addStockItem: (item) => {
        const newItem:StockItem={...item,id:"st"+Date.now(),lastUpdated:today()};
        set(s=>({stock:[...s.stock,newItem]}));
        dbUpsert("stock",newItem.id,newItem);
      },
      updateStockItem: (id,fields) => {
        set(s=>({stock:s.stock.map(x=>x.id===id?{...x,...fields,lastUpdated:today()}:x)}));
        const item=get().stock.find(x=>x.id===id);
        if(item) dbUpsert("stock",id,item);
      },
      deleteStockItem: (id) => {
        set(s=>({stock:s.stock.filter(x=>x.id!==id)}));
        dbDelete("stock",id);
      },

      // ── Suppliers ─────────────────────────────────────────
      suppliers: INITIAL_SUPPLIERS as Supplier[],
      addSupplier: (s) => {
        const sup:Supplier={...s,id:"sup"+Date.now(),totalOrders:0,totalSum:0};
        set(st=>({suppliers:[...st.suppliers,sup]}));
        dbUpsert("suppliers",sup.id,sup);
      },
      updateSupplier: (id,fields) => {
        set(s=>({suppliers:s.suppliers.map(x=>x.id===id?{...x,...fields}:x)}));
        const sup=get().suppliers.find(x=>x.id===id);
        if(sup) dbUpsert("suppliers",id,sup);
      },
      deleteSupplier: (id) => {
        set(s=>({suppliers:s.suppliers.filter(x=>x.id!==id)}));
        dbDelete("suppliers",id);
      },

      // ── Finance ───────────────────────────────────────────
      financeTx: [],
      addTx: (tx) => {
        const { usdRate } = get();
        // Auto-calculate amountTJS and amountUSD based on currency
        let amountTJS = tx.amountTJS ?? tx.amount;
        let amountUSD = (tx as any).amountUSD ?? 0;
        if (tx.currency === "USD") {
          amountTJS = Math.round(tx.amount * usdRate);
          amountUSD = tx.amount;
        } else if (tx.currency === "TJS") {
          amountTJS = tx.amount;
          amountUSD = usdRate > 0 ? Math.round((tx.amount / usdRate) * 100) / 100 : 0;
        }
        const newTx = { ...tx, id:"f"+Date.now()+Math.random().toString(36).slice(2,5), amountTJS, amountUSD };
        set(s=>({financeTx:[newTx,...s.financeTx]}));
        // Persist to DB in background
        dbUpsert("finance_tx",newTx.id,newTx).catch(e=>console.error("addTx DB error:",e));
      },
      deleteTx: (id) => {
        set(s=>({financeTx:s.financeTx.filter(t=>t.id!==id)}));
        dbDelete("finance_tx",id);
      },
      updateTx: (id,fields) => {
        set(s=>({financeTx:s.financeTx.map(t=>t.id===id?{...t,...fields}:t)}));
        const tx=get().financeTx.find(t=>t.id===id);
        if(tx) dbUpsert("finance_tx",id,tx);
      },

      // ── Employees ─────────────────────────────────────────
      employees:[],
      salaryPayments:[],
      addEmployee:(e)=>{
        const emp:Employee={...e,id:"emp"+Date.now()};
        set(s=>({employees:[...s.employees,emp]}));
        dbUpsert("employees",emp.id,emp);
      },
      updateEmployee:(id,fields)=>{
        set(s=>({employees:s.employees.map(e=>e.id===id?{...e,...fields}:e)}));
        const e=get().employees.find(x=>x.id===id);
        if(e) dbUpsert("employees",id,e);
      },
      deleteEmployee:(id)=>{
        set(s=>({employees:s.employees.filter(e=>e.id!==id)}));
        dbDelete("employees",id);
      },
      generateMonthlySalaries:(month)=>{
        const active=get().employees.filter(e=>e.isActive);
        const existing=get().salaryPayments.filter(p=>p.month===month).map(p=>p.employeeId);
        const newPays=active.filter(e=>!existing.includes(e.id)).map(e=>({
          id:"sal"+Date.now()+e.id,employeeId:e.id,month,
          baseAmount:e.salaryAmount,bonus:0,deductions:0,netAmount:e.salaryAmount,
          isPaid:false,createdBy:"",
        }));
        set(s=>({salaryPayments:[...newPays,...s.salaryPayments]}));
        newPays.forEach(p=>dbUpsert("salary_payments",p.id,p));
      },
      paySalary:(paymentId)=>{
        const p=get().salaryPayments.find(x=>x.id===paymentId);
        const emp=p?get().employees.find(e=>e.id===p.employeeId):null;
        set(s=>({salaryPayments:s.salaryPayments.map(x=>x.id===paymentId?{...x,isPaid:true,paidDate:today()}:x)}));
        if(p&&emp){
          get().addTx({date:today(),type:"expense",category:"salaries",amount:p.netAmount,currency:"TJS",amountTJS:p.netAmount,description:`Маоши ${emp.name} · ${p.month}`,createdBy:""});
          const updated=get().salaryPayments.find(x=>x.id===paymentId);
          if(updated) dbUpsert("salary_payments",paymentId,updated);
        }
      },
      updateSalaryPayment:(id,fields)=>{
        set(s=>({salaryPayments:s.salaryPayments.map(p=>p.id===id?{...p,...fields}:p)}));
        const p=get().salaryPayments.find(x=>x.id===id);
        if(p) dbUpsert("salary_payments",id,p);
      },

      // ── Invoices ──────────────────────────────────────────
      invoices:[],
      addInvoice:(inv)=>{
        const newInv={...inv,id:"inv"+Date.now()};
        set(s=>({invoices:[newInv,...s.invoices]}));
        dbUpsert("invoices",newInv.id,newInv);
      },
      updateInvoice:(id,fields)=>{
        set(s=>({invoices:s.invoices.map(i=>i.id===id?{...i,...fields}:i)}));
        const inv=get().invoices.find(i=>i.id===id);
        if(inv) dbUpsert("invoices",id,inv);
      },
      payInvoice:(id,amount)=>{
        const inv=get().invoices.find(i=>i.id===id);
        if(!inv)return;
        const newPaid=inv.paidAmount+amount;
        const status=newPaid>=inv.totalAmount?"paid":newPaid>0?"partial":"sent";
        get().updateInvoice(id,{paidAmount:newPaid,status});
        if(inv.type==="incoming") get().addTx({date:today(),type:"expense",category:"materials",amount,currency:"TJS",amountTJS:amount,description:`${inv.number} · ${inv.supplierName}`,createdBy:""});
      },
      deleteInvoice:(id)=>{
        set(s=>({invoices:s.invoices.filter(i=>i.id!==id)}));
        dbDelete("invoices",id);
      },

      // ── Budget ────────────────────────────────────────────
      budgetItems:[],
      setBudgetItem:(item)=>{
        const id=`bud-${item.year}-${item.month}-${item.category}${item.projectId?"-"+item.projectId:""}`;
        set(s=>({budgetItems:[...s.budgetItems.filter(b=>b.id!==id),{...item,id}]}));
        dbUpsert("budget_items",id,{...item,id});
      },
      deleteBudgetItem:(id)=>{
        set(s=>({budgetItems:s.budgetItems.filter(b=>b.id!==id)}));
        dbDelete("budget_items",id);
      },

      // ── Taxes ─────────────────────────────────────────────
      taxRecords:[],
      addTaxRecord:(t)=>{
        const newT={...t,id:"tax"+Date.now()};
        set(s=>({taxRecords:[newT,...s.taxRecords]}));
        dbUpsert("tax_records",newT.id,newT);
      },
      updateTaxRecord:(id,fields)=>{
        set(s=>({taxRecords:s.taxRecords.map(t=>t.id===id?{...t,...fields}:t)}));
        const t=get().taxRecords.find(x=>x.id===id);
        if(t) dbUpsert("tax_records",id,t);
      },
      payTax:(id)=>{
        const t=get().taxRecords.find(x=>x.id===id);
        set(s=>({taxRecords:s.taxRecords.map(x=>x.id===id?{...x,isPaid:true,paidDate:today(),paidAmount:x.amount}:x)}));
        if(t) get().addTx({date:today(),type:"expense",category:"admin",amount:t.amount,currency:"TJS",amountTJS:t.amount,description:`Андоз: ${t.name}`,createdBy:""});
        const updated=get().taxRecords.find(x=>x.id===id);
        if(updated) dbUpsert("tax_records",id,updated);
      },

      // ── Tasks ─────────────────────────────────────────────
      tasks:[],
      addTask:(t)=>{
        const newT={...t,id:"t"+Date.now(),createdAt:today()};
        set(s=>({tasks:[newT,...s.tasks]}));
        dbUpsert("tasks",newT.id,newT);
      },
      updateTaskStatus:(id,status)=>{
        set(s=>({tasks:s.tasks.map(t=>t.id===id?{...t,status}:t)}));
        const t=get().tasks.find(x=>x.id===id);
        if(t) dbUpsert("tasks",id,t);
      },

      // ── DB Sync ───────────────────────────────────────────
      // ── Agent Advances ────────────────────────────────────
      agentAdvances: [] as any[],
      addAgentAdvance: async (adv: any) => {
        const newAdv = { ...adv, id: "adv"+Date.now() };
        set((s:any) => ({ agentAdvances: [newAdv, ...(s.agentAdvances||[])] }));
        await dbUpsert("agent_advances", newAdv.id, newAdv);
      },
      loadAgentAdvances: async () => {
        const rows = await dbGetAll("agent_advances");
        const advances = rows.map((r:any) => r.data ?? r);
        set({ agentAdvances: advances } as any);
        // Also save to localStorage for offline fallback
        try {
          const byAgent: Record<string,any[]> = {};
          advances.forEach((a:any) => {
            if (!byAgent[a.agentId]) byAgent[a.agentId] = [];
            byAgent[a.agentId].push(a);
          });
          localStorage.setItem("burji-agents-v1", JSON.stringify({ e:[], a:advances }));
        } catch {}
      },

      loadFromDB: async () => {
        if (!isConfigured) { console.log("Supabase not configured — using localStorage"); return; }
        set({ _loading: true });
        try {
          const [
            projects, apartments, payments, contracts,
            stock, stockMov, batches, financeTx,
            employees, salaryPays, invoices, suppliers,
            taxRecs, tasks, budgetItems, logsData,
          ] = await Promise.all([
            dbGetAll("projects"), dbGetAll("apartments"), dbGetAll("payments"), dbGetAll("contracts"),
            dbGetAll("stock"), dbGetAll("stock_movements"), dbGetAll("batches"), dbGetAll("finance_tx"),
            dbGetAll("agent_advances"),
            dbGetAll("employees"), dbGetAll("salary_payments"), dbGetAll("invoices"), dbGetAll("suppliers"),
            dbGetAll("tax_records"), dbGetAll("tasks"), dbGetAll("budget_items"), dbGetAll("logs"),
          ]);

          const extract = (rows: any[]) => rows.map(r => r.data ?? r);

          // Load projects first to get aptLayout
          const projectsData = extract(projects);

          const aptsByProject: Record<number,Apartment[]> = {};
          extract(apartments).forEach((a:any) => {
            // Sync rooms from aptLayout (source of truth)
            const proj = projectsData.find((p:any) => p.id === a.projectId);
            if (proj?.aptLayout) {
              const cell = proj.aptLayout.find((c:any) =>
                c.floor === a.floor && c.block === a.block && c.section === a.section
              );
              if (cell && cell.rooms) a.rooms = cell.rooms;
            }
            if (!aptsByProject[a.projectId]) aptsByProject[a.projectId] = [];
            aptsByProject[a.projectId].push(a);
          });

          // Renumber apartments: sort by block→floor(asc)→section so apt 1 = ground floor
          Object.keys(aptsByProject).forEach(pid => {
            const sorted = aptsByProject[+pid].sort((a:any,b:any) =>
              (a.block??1)-(b.block??1) || a.floor-b.floor || (a.section??1)-(b.section??1)
            );
            sorted.forEach((a:any, i:number) => { a.number = i + 1; });
            aptsByProject[+pid] = sorted;
          });

          const paymentsMap: Record<string,Payment[]> = {};
          extract(payments).forEach((p:any) => {
            if (!paymentsMap[p.aptId]) paymentsMap[p.aptId] = [];
            paymentsMap[p.aptId].push(p);
          });

          const contractsMap: Record<string,Contract> = {};
          contracts.forEach((r:any) => { contractsMap[r.apt_id ?? r.id] = r.data ?? r; });

          const stockData   = extract(stock);
          const suppData    = extract(suppliers);

          // No auto-sync needed - addPayment already creates financeTx via addTx
          // Using stable ids prevents duplicates
          const allFinanceTx = extract(financeTx);
          const agentAdvData = rows[rows.length-1] ?? [];
          const allAgentAdv = extract(agentAdvData);
          // Sync to localStorage for offline use
          try { localStorage.setItem("burji-agents-v1", JSON.stringify({ e:[], a:allAgentAdv })); } catch {}

          set({
            projects:       projectsData,
            aptsByProject,
            payments:       paymentsMap,
            contracts:      contractsMap,
            stock:          stockData.length > 0 ? stockData : INITIAL_STOCK as StockItem[],
            suppliers:      suppData.length > 0 ? suppData : INITIAL_SUPPLIERS as Supplier[],
            stockMovements: extract(stockMov),
            batches:        extract(batches),
            financeTx:      allFinanceTx,
            agentAdvances:  allAgentAdv,
            employees:      extract(employees),
            salaryPayments: extract(salaryPays),
            invoices:       extract(invoices),
            taxRecords:     extract(taxRecs),
            tasks:          extract(tasks),
            budgetItems:    extract(budgetItems),
            logs:           extract(logsData).sort((a:any,b:any)=>b.timestamp?.localeCompare(a.timestamp||"")||0),
            _dbLoaded:      true,
            _loading:       false,
          });
          console.log("✅ Loaded from Supabase");
        } catch(err) {
          console.error("❌ DB load error:", err);
          set({ _loading: false, _dbLoaded: true });
        }
      },

      saveInitialData: async () => {
        if (!isConfigured) return;
        // Save initial stock and suppliers if DB is empty
        const stocks = await dbGetAll("stock");
        if (stocks.length === 0) {
          for (const item of INITIAL_STOCK) {
            await dbUpsert("stock", item.id, item);
          }
        }
        const sups = await dbGetAll("suppliers");
        if (sups.length === 0) {
          for (const s of INITIAL_SUPPLIERS) {
            await dbUpsert("suppliers", s.id, s);
          }
        }
      },
    }),
    { name: "burji-erp-store-v1", skipHydration: true }
  )
);
