"use client";
import { useState, useEffect } from "react";
import Navbar from "@/components/layout/Navbar";
import { useStore } from "@/lib/store";
import { useSmsStore, fillTemplate } from "@/lib/smsStore";
import { useAuthStore } from "@/lib/authStore";
import { aptTotalPrice } from "@/lib/utils";

interface QueueItem {
  aptId: string; clientName: string; phone: string;
  aptNum: number; projectName: string;
  amount: number; dueLabel: string;
  overdueDays: number; type: "due_tomorrow"|"overdue"|"due_week";
}

export default function SmsPage() {
  const [tab, setTab]     = useState<"queue"|"history"|"templates"|"settings">("queue");
  const [sending, setSending] = useState<Set<string>>(new Set());
  const [mounted, setMounted] = useState(false);
  useEffect(() => { useStore.persist.rehydrate();
    setMounted(true); useSmsStore.persist.rehydrate(); }, []);

  const { projects, getApts, payments, contracts = {} } = useStore();
  const { messages, templates, apiKey, senderName, isConfigured,
          setApiConfig, sendSms, updateTemplate, saveTemplate } = useSmsStore();
  const { currentUser, hasAccess , isLoggedIn } = useAuthStore();
  if (!mounted) return null;
  if (!isLoggedIn) { return null; }
  if (!hasAccess("sms","view")) return (
    <div className="min-h-screen bg-[#f7f7f5] flex flex-col items-center justify-center gap-4">
      <div className="text-4xl">🔒</div>
      <div className="text-[15px] font-semibold">Дастрасӣ маҳдуд</div>
      <div className="text-[12px] text-gray-400">SMS — дастрасӣ нест</div>
    </div>
  );

  // ── Build real queue from contracts + payments ──
  const today = new Date(); today.setHours(0,0,0,0);
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate()+1);
  const nextWeek  = new Date(today); nextWeek.setDate(nextWeek.getDate()+7);

  const queue: QueueItem[] = [];

  projects.filter(p=>p.status==="active").forEach(proj => {
    getApts(proj.id).filter(a=>a.status==="sold"&&a.client&&a.clientPhone).forEach(apt => {
      const contract = contracts?.[apt.id];
      const pays     = payments[apt.id] ?? [];
      const total    = aptTotalPrice(apt.area, apt.pricePerSqm);
      const paid     = pays.reduce((s,p)=>s+p.sumTJS,0);
      const debt     = total - paid;
      if (debt <= 0) return;

      // Calculate expected next payment date
      let nextDue: Date | null = null;
      let nextAmount = 0;
      let overdDays  = 0;

      if (contract?.paymentType === "install" && contract.installmentMonths > 0) {
        const start    = new Date(contract.contractDate);
        const monthly  = Math.round((contract.totalDisplay - Math.round(contract.totalDisplay*(contract.downPaymentPct/100))) / contract.installmentMonths);
        const monthsPaid = pays.length;
        nextDue    = new Date(start);
        nextDue.setMonth(nextDue.getMonth() + monthsPaid + 1);
        nextDue.setHours(0,0,0,0);
        nextAmount = monthly;
        overdDays  = Math.max(0, Math.floor((today.getTime() - nextDue.getTime()) / 86400000));
      } else {
        // No schedule — just show if has debt
        if (debt > 0) {
          nextDue    = new Date(today);
          nextAmount = Math.round(debt);
          overdDays  = 30; // assume overdue
        }
      }

      if (!nextDue) return;

      const diff = Math.floor((nextDue.getTime() - today.getTime()) / 86400000);

      let type: QueueItem["type"] | null = null;
      let dueLabel = "";
      if (overdDays > 0) { type = "overdue"; dueLabel = `${overdDays} рӯз таъхир`; }
      else if (diff === 1) { type = "due_tomorrow"; dueLabel = "Фардо"; }
      else if (diff >= 0 && diff <= 7) { type = "due_week"; dueLabel = `${diff} рӯз дигар`; }

      if (type) {
        queue.push({ aptId:apt.id, clientName:apt.client!, phone:apt.clientPhone!,
          aptNum:apt.number, projectName:proj.name,
          amount:nextAmount, dueLabel, overdueDays:overdDays, type });
      }
    });
  });

  const overdue   = queue.filter(q=>q.type==="overdue");
  const dueTomorrow = queue.filter(q=>q.type==="due_tomorrow");
  const dueWeek   = queue.filter(q=>q.type==="due_week");

  const sendOne = async (item: QueueItem) => {
    const triggerMap = { due_tomorrow:"payment_due", overdue:"overdue", due_week:"payment_due" } as const;
    const tmpl = templates.find(t=>t.trigger===triggerMap[item.type]&&t.isDefault);
    if (!tmpl) { alert("Шаблон ёфт нашуд"); return; }
    const text = fillTemplate(tmpl.text, {
      "ном": item.clientName, "маблағ": item.amount.toLocaleString("ru"),
      "кв_рақам": String(item.aptNum), "лоиҳа": item.projectName,
      "сана": item.dueLabel, "қисмпардохт": item.amount.toLocaleString("ru"),
      "рӯз_таъхир": String(item.overdueDays),
    });
    setSending(s=>new Set(s).add(item.aptId));
    await sendSms(item.phone, text, {
      aptId:item.aptId, clientName:item.clientName, phone:item.phone,
      trigger: item.type==="overdue"?"overdue":"payment_due",
      createdBy: currentUser?.name??"",
    });
    setSending(s=>{ const n=new Set(s); n.delete(item.aptId); return n; });
  };

  const sendAll = async (items: QueueItem[]) => {
    for (const item of items) await sendOne(item);
  };

  const wasSent = (aptId: string) =>
    messages.some(m=>m.aptId===aptId && m.status==="sent" &&
      new Date(m.createdAt).toDateString()===new Date().toDateString());

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <Navbar />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-[18px] font-semibold">SMS Огоҳиҳо</h1>
            <p className="text-[12px] text-gray-400 mt-0.5">
              {isConfigured ? "✅ payom.tj пайваст" : "⚠️ Демо режим — API ключ лозим аст"}
            </p>
          </div>
          {queue.length>0 && tab==="queue" && (
            <button onClick={()=>sendAll(queue.filter(q=>!wasSent(q.aptId)))}
              className="px-4 py-2 bg-[#1a1a1a] text-white rounded-xl text-[12px] font-medium hover:bg-gray-800">
              Ба ҳамааш SMS ({queue.filter(q=>!wasSent(q.aptId)).length})
            </button>
          )}
        </div>

        {/* KPI */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          {[
            {lbl:"Таъхир",      val:overdue.length,    c:"text-red-600",   bg:"bg-red-50"},
            {lbl:"Фардо пардохт",val:dueTomorrow.length,c:"text-amber-600", bg:"bg-amber-50"},
            {lbl:"Ин ҳафта",   val:dueWeek.length,    c:"text-blue-600",  bg:""},
          ].map(k=>(
            <div key={k.lbl} className={`bg-white border border-gray-100 rounded-2xl p-4 ${k.bg}`}>
              <div className="text-[11px] text-gray-400 mb-1">{k.lbl}</div>
              <div className={`text-[24px] font-semibold ${k.c}`}>{k.val}</div>
              <div className="text-[11px] text-gray-400">нафар</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-5 bg-gray-100 rounded-xl p-1 w-fit">
          {[["queue","Навбат"],["history","Таърих"],["templates","Шаблонҳо"],["settings","API Танзим"]].map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k as any)}
              className={`px-4 py-2 rounded-lg text-[12px] transition-all ${tab===k?"bg-white font-medium shadow-sm":"text-gray-500"}`}>
              {l}{k==="queue"&&queue.length>0?` (${queue.length})`:""}
            </button>
          ))}
        </div>

        {/* QUEUE */}
        {tab==="queue" && (
          <div className="space-y-4">
            {overdue.length>0&&<QueueSection title="🔴 Таъхир" items={overdue} wasSent={wasSent} sending={sending} onSend={sendOne} onSendAll={()=>sendAll(overdue)}/>}
            {dueTomorrow.length>0&&<QueueSection title="🟡 Фардо пардохт" items={dueTomorrow} wasSent={wasSent} sending={sending} onSend={sendOne} onSendAll={()=>sendAll(dueTomorrow)}/>}
            {dueWeek.length>0&&<QueueSection title="🔵 Ин ҳафта" items={dueWeek} wasSent={wasSent} sending={sending} onSend={sendOne} onSendAll={()=>sendAll(dueWeek)}/>}
            {queue.length===0&&(
              <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400">
                <div className="text-3xl mb-3">✅</div>
                <div className="text-[13px]">Ҳамаи пардохтҳо дар мӯҳлат · SMS лозим нест</div>
              </div>
            )}
          </div>
        )}

        {/* HISTORY */}
        {tab==="history" && (
          <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <span className="text-[13px] font-semibold">Таърихи фиристодашуда ({messages.length})</span>
            </div>
            <table className="w-full text-[12px]">
              <thead><tr className="border-b border-gray-100">
                {["Сана","Мизоҷ","Телефон","Матн","Ҳолат"].map(h=>(
                  <th key={h} className="text-left py-2.5 px-4 text-gray-400 font-medium">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {messages.length===0&&<tr><td colSpan={5} className="text-center py-8 text-gray-400">Таърих холӣ аст</td></tr>}
                {messages.map(m=>(
                  <tr key={m.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="py-2.5 px-4 text-gray-500 whitespace-nowrap text-[11px]">
                      {new Date(m.createdAt).toLocaleDateString("ru",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}
                    </td>
                    <td className="py-2.5 px-4 font-medium">{m.clientName}</td>
                    <td className="py-2.5 px-4 text-gray-500">{m.phone}</td>
                    <td className="py-2.5 px-4 text-gray-500 max-w-xs truncate">{m.text}</td>
                    <td className="py-2.5 px-4">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                        m.status==="sent"?"bg-green-50 text-green-700":
                        m.status==="failed"?"bg-red-50 text-red-700":"bg-amber-50 text-amber-700"}`}>
                        {m.status==="sent"?"Фиристода шуд":m.status==="failed"?"Хатогӣ":"Дар интизор"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TEMPLATES */}
        {tab==="templates" && (
          <div className="space-y-3">
            {templates.map(t=>(
              <div key={t.id} className="bg-white border border-gray-100 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[13px] font-semibold">{t.name}</div>
                  {t.isDefault&&<span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">Стандарт</span>}
                </div>
                <textarea className="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[12px] resize-none" rows={3}
                  value={t.text} onChange={e=>updateTemplate(t.id,e.target.value)}/>
                <div className="text-[10px] text-gray-400 mt-1">{t.text.length} аломат</div>
              </div>
            ))}
            <div className="bg-gray-50 border border-dashed border-gray-200 rounded-2xl p-4 text-[12px] text-gray-500">
              <div className="font-medium mb-2">Тағирёбандаҳо:</div>
              <div className="flex flex-wrap gap-2">
                {["{ном}","{маблағ}","{кв_рақам}","{лоиҳа}","{сана}","{қисмпардохт}","{рӯз_таъхир}"].map(v=>(
                  <span key={v} className="px-2 py-0.5 bg-white border border-gray-200 rounded-lg font-mono text-[11px]">{v}</span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* API SETTINGS */}
        {tab==="settings" && (
          <ApiSettings apiKey={apiKey} senderName={senderName} isConfigured={isConfigured} setApiConfig={setApiConfig}/>
        )}
      </div>
    </div>
  );
}

function QueueSection({title,items,wasSent,sending,onSend,onSendAll}:any) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
        <span className="text-[13px] font-semibold">{title} · {items.length} нафар</span>
        <button onClick={onSendAll}
          className="text-[11px] px-3 py-1.5 bg-[#1a1a1a] text-white rounded-lg hover:bg-gray-800">
          Ба ҳамааш →
        </button>
      </div>
      {items.map((item:any)=>{
        const sent=wasSent(item.aptId);
        const inProgress=sending.has(item.aptId);
        return (
          <div key={item.aptId} className="flex items-center gap-3 px-5 py-3 border-b border-gray-50 last:border-0">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${item.type==="overdue"?"bg-red-500":item.type==="due_tomorrow"?"bg-amber-400":"bg-blue-400"}`}/>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] font-medium">{item.clientName}</div>
              <div className="text-[11px] text-gray-400">
                кв.{item.aptNum} · {item.projectName} · {item.phone}
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="text-[12px] font-semibold">{item.amount.toLocaleString()} TJS</div>
              <div className={`text-[10px] font-medium ${item.type==="overdue"?"text-red-600":"text-amber-600"}`}>{item.dueLabel}</div>
            </div>
            <button
              disabled={sent||inProgress}
              onClick={()=>onSend(item)}
              className={`flex-shrink-0 text-[11px] px-3 py-1.5 rounded-lg font-medium transition-all ${
                sent?"bg-green-50 text-green-700 cursor-default":
                inProgress?"bg-gray-100 text-gray-400 cursor-wait":
                "bg-[#1a1a1a] text-white hover:bg-gray-800"}`}>
              {sent?"✓ Фиристода":inProgress?"...":"SMS →"}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function ApiSettings({apiKey,senderName,isConfigured,setApiConfig}:any) {
  const [key,setKey]=useState(apiKey);
  const [sender,setSender]=useState(senderName);
  const [saved,setSaved]=useState(false);
  const inp="w-full px-3 py-2.5 border border-gray-100 rounded-xl text-[12px]";
  return (
    <div className="max-w-lg">
      <div className="bg-white border border-gray-100 rounded-2xl p-5">
        <div className="text-[14px] font-semibold mb-4">API — payom.tj</div>
        <div className="bg-gray-50 rounded-xl p-3 mb-4 font-mono text-[11px] text-gray-600">
          POST https://gateway.payom.tj/api/message<br/>
          Authorization: Bearer <span className="text-amber-600">API_KEY</span>
        </div>
        <div className="space-y-3">
          <div><label className="text-[11px] text-gray-400 block mb-1">API Ключ (Bearer Token)</label>
            <input type="password" className={inp} value={key} onChange={e=>setKey(e.target.value)} placeholder="Ключро ин ҷо ворид кунед"/></div>
          <div><label className="text-[11px] text-gray-400 block mb-1">senderName</label>
            <input className={inp} value={sender} onChange={e=>setSender(e.target.value)} placeholder="BurjiBohtar"/></div>
        </div>
        <button onClick={()=>{setApiConfig(key,sender);setSaved(true);setTimeout(()=>setSaved(false),2000);}}
          className={`mt-4 px-5 py-2.5 rounded-xl text-[12px] font-medium transition-all ${saved?"bg-green-50 text-green-700":"bg-[#1a1a1a] text-white hover:bg-gray-800"}`}>
          {saved?"✓ Сабт шуд":"Сабт кардан"}
        </button>
        {!isConfigured&&(
          <div className="mt-3 text-[11px] text-amber-600 bg-amber-50 rounded-xl px-3 py-2">
            ⚠️ API ключ нест — SMS дар демо режим кор мекунад (реалан нафиристода мешавад)
          </div>
        )}
      </div>
    </div>
  );
}
