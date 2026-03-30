"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface SmsMessage {
  id: string; aptId: string; clientName: string; phone: string;
  text: string; status: "pending"|"sent"|"failed"|"scheduled";
  scheduledFor?: string; sentAt?: string; error?: string;
  trigger: "manual"|"payment_due"|"overdue"|"payment_received";
  createdBy: string; createdAt: string;
}

export interface SmsTemplate {
  id: string; name: string; trigger: SmsMessage["trigger"]; text: string; isDefault: boolean;
}

interface SmsStore {
  apiKey: string; senderName: string; isConfigured: boolean;
  messages: SmsMessage[]; templates: SmsTemplate[];
  setApiConfig: (key: string, sender: string) => void;
  sendSms: (phone: string, text: string, meta: Omit<SmsMessage,"id"|"createdAt"|"status"|"sentAt"|"error">) => Promise<boolean>;
  saveTemplate: (t: Omit<SmsTemplate,"id">) => void;
  updateTemplate: (id: string, text: string) => void;
  getTemplate: (trigger: SmsMessage["trigger"]) => SmsTemplate | undefined;
}

const DEFAULT_TEMPLATES: SmsTemplate[] = [
  {
    id:"t1", name:"Пардохти фардо", trigger:"payment_due", isDefault:true,
    text:"Ҳурматлӣ {ном}, фардо {сана} пардохти {маблағ} TJS барои кв.{кв_рақам} аз {лоиҳа}. Савол: +992 44 XXX-XX-XX"
  },
  {
    id:"t2", name:"Таъхири пардохт", trigger:"overdue", isDefault:true,
    text:"Ҳурматлӣ {ном}, пардохти {маблағ} TJS барои кв.{кв_рақам} {рӯз_таъхир} рӯз таъхир шудааст. Лутфан тамос гиред: +992 44 XXX-XX-XX"
  },
  {
    id:"t3", name:"Пардохт қабул шуд", trigger:"payment_received", isDefault:true,
    text:"Ҳурматлӣ {ном}, пардохти {маблағ} TJS барои кв.{кв_рақам} қабул шуд. Ташаккур! ҶДММ «Бурҷи Бохтар»"
  },
];

export const useSmsStore = create<SmsStore>()(
  persist(
    (set, get) => ({
      apiKey: "", senderName: "BurjiBohtar", isConfigured: false,
      messages: [], templates: DEFAULT_TEMPLATES,

      setApiConfig: (key, sender) => set({ apiKey:key, senderName:sender, isConfigured:!!key }),

      sendSms: async (phone, text, meta) => {
        const { apiKey, senderName, isConfigured } = get();
        const msg: SmsMessage = {
          ...meta, id:"sms"+Date.now(), status:"pending",
          phone, text, createdAt: new Date().toISOString(),
        };
        set(s => ({ messages:[msg,...s.messages] }));

        if (!isConfigured || !apiKey) {
          // Demo mode - mark as sent after delay
          setTimeout(() => {
            set(s => ({ messages: s.messages.map(m => m.id===msg.id ? {...m,status:"sent",sentAt:new Date().toISOString()} : m) }));
          }, 1000);
          return true;
        }

        try {
          const res = await fetch("https://gateway.payom.tj/api/message", {
            method:"POST",
            headers:{
              "Accept":"application/json",
              "Content-Type":"application/json",
              "Authorization":"Bearer "+apiKey,
            },
            body: JSON.stringify({ telephone:phone, text, senderName, type:"SMS" }),
          });
          const ok = res.ok;
          set(s => ({ messages: s.messages.map(m => m.id===msg.id
            ? {...m, status:ok?"sent":"failed", sentAt:ok?new Date().toISOString():undefined, error:ok?undefined:"HTTP "+res.status}
            : m
          )}));
          return ok;
        } catch(e:any) {
          set(s => ({ messages: s.messages.map(m => m.id===msg.id ? {...m,status:"failed",error:e.message} : m) }));
          return false;
        }
      },

      saveTemplate: (t) => set(s => ({ templates:[...s.templates,{...t,id:"t"+Date.now()}] })),
      updateTemplate: (id, text) => set(s => ({ templates:s.templates.map(t=>t.id===id?{...t,text}:t) })),
      getTemplate: (trigger) => get().templates.find(t=>t.trigger===trigger&&t.isDefault),
    }),
    { name:"burji-sms-v2", skipHydration:true }
  )
);

export function fillTemplate(template: string, vars: Record<string,string>): string {
  let t = template;
  Object.entries(vars).forEach(([k,v]) => { t = t.replaceAll("{"+k+"}", v); });
  return t;
}
