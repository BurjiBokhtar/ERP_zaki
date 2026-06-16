"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { dbGetAll, dbUpsert, dbDelete, isConfigured } from "./supabase";

// ── Password hashing (sync, FNV-based double-pass) ────────────
const PWD_PREFIX = "§bb:";
function hashPwd(raw: string): string {
  const s = "burji-erp-2024:" + raw;
  let h1 = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0;
  let h2 = 0x811c9dc5 >>> 0;
  for (let i = s.length - 1; i >= 0; i--) h2 = Math.imul(h2 ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return PWD_PREFIX + h1.toString(16).padStart(8,"0") + h2.toString(16).padStart(8,"0");
}
function checkPwd(raw: string, stored: string): boolean {
  return stored.startsWith(PWD_PREFIX) ? hashPwd(raw) === stored : raw === stored;
}

export type ModuleKey = "crm"|"production"|"warehouse"|"finance"|"tasks"|"sms"|"log"|"users"|"settings";
export type AccessLevel = "none"|"view"|"edit"|"admin";

export interface AuthUser {
  id: string;
  name: string;
  initials: string;
  role: string;
  email: string;
  password: string;
  phone?: string;
  isActive?: boolean;
  createdAt?: string;
  access: Record<ModuleKey, AccessLevel>;
  allowedProjects?: number[];   // empty/undefined = all projects
  financeOnlyOwnProjects?: boolean; // only see finance of own projects
  linkedEmployeeId?: string;    // links auth user to employee record
  avatarColor?: string;
}

export const DEFAULT_ACCESS: Record<string, Record<ModuleKey, AccessLevel>> = {
  admin:      { crm:"admin", production:"admin", warehouse:"admin", finance:"admin", tasks:"admin", sms:"admin", log:"admin", users:"admin", settings:"admin" },
  office:     { crm:"edit",  production:"view",  warehouse:"view",  finance:"view",  tasks:"edit",  sms:"edit",  log:"view",  users:"none",  settings:"none" },
  production: { crm:"view",  production:"edit",  warehouse:"edit",  finance:"none",  tasks:"edit",  sms:"view",  log:"view",  users:"none",  settings:"none" },
  warehouse:  { crm:"view",  production:"view",  warehouse:"edit",  finance:"none",  tasks:"edit",  sms:"none",  log:"view",  users:"none",  settings:"none" },
  finance:    { crm:"view",  production:"view",  warehouse:"view",  finance:"admin", tasks:"edit",  sms:"none",  log:"view",  users:"none",  settings:"none" },
  agent:      { crm:"none",  production:"none",  warehouse:"none",  finance:"none",  tasks:"none",  sms:"none",  log:"none",  users:"none",  settings:"none" },
  viewer:     { crm:"view",  production:"view",  warehouse:"view",  finance:"view",  tasks:"view",  sms:"none",  log:"view",  users:"none",  settings:"none" },
};

const FALLBACK_ADMIN: AuthUser = {
  id:"admin", name:"Администратор", initials:"АД", role:"admin",
  email:"admin@burji.tj", password: hashPwd("admin123"), isActive:true,
  access: DEFAULT_ACCESS.admin,
};

// Session timeout: 8 hours of inactivity (reasonable for work day)
const SESSION_HOURS = 8;
const SESSION_MS = SESSION_HOURS * 60 * 60 * 1000;

interface AuthStore {
  users: AuthUser[];
  currentUser: AuthUser | null;
  isLoggedIn: boolean;
  wrongAttempts: number;
  isLockedOut: boolean;
  lockoutUntil: number;
  lastActivity: number;
  loginTime: number;        // when user logged in

  loadUsers: () => Promise<void>;
  login: (email: string, password: string) => "ok"|"wrong"|"locked";
  logout: () => void;
  updateActivity: () => void;
  checkSession: () => boolean;
  hasAccess: (module: ModuleKey, level?: AccessLevel) => boolean;
  addUser: (u: Omit<AuthUser,"id">) => Promise<void>;
  updateUser: (id: string, fields: Partial<AuthUser>) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  updateUserAccess: (id: string, fields: any) => void;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      users: [FALLBACK_ADMIN],
      currentUser: null,
      isLoggedIn: false,
      wrongAttempts: 0,
      isLockedOut: false,
      lockoutUntil: 0,
      lastActivity: Date.now(),
      loginTime: 0,

      loadUsers: async () => {
        if (!isConfigured) return;
        try {
          const rows = await dbGetAll("app_users");
          if (rows.length > 0) {
            const users = rows.map((r:any) => r.data ?? r);
            set({ users });
          }
        } catch(e) { console.error("loadUsers:", e); }
      },

      login: (email, password) => {
        const { isLockedOut, lockoutUntil, wrongAttempts, users } = get();
        if (isLockedOut && Date.now() < lockoutUntil) return "locked";
        if (isLockedOut && Date.now() >= lockoutUntil) set({ isLockedOut:false, wrongAttempts:0, lockoutUntil:0 });

        const user = users.find(u =>
          u.email.toLowerCase()===email.toLowerCase() &&
          checkPwd(password, u.password) &&
          u.isActive!==false
        );
        if (!user) {
          const attempts = wrongAttempts + 1;
          if (attempts >= 3) set({ wrongAttempts:attempts, isLockedOut:true, lockoutUntil:Date.now()+30*60*1000 });
          else set({ wrongAttempts:attempts });
          return "wrong";
        }
        // Auto-upgrade legacy plain-text passwords to hashed
        if (!user.password.startsWith(PWD_PREFIX)) {
          setTimeout(() => get().updateUser(user.id, { password: hashPwd(password) }), 0);
        }
        const now = Date.now();
        const enforcedUser = user.role === "agent"
          ? { ...user, access: DEFAULT_ACCESS.agent }
          : user;
        set({ currentUser:enforcedUser, isLoggedIn:true, wrongAttempts:0, isLockedOut:false, lastActivity:now, loginTime:now });
        return "ok";
      },

      logout: () => set({ currentUser:null, isLoggedIn:false, loginTime:0 }),

      updateActivity: () => set({ lastActivity:Date.now() }),

      checkSession: () => {
        const { lastActivity, isLoggedIn, loginTime } = get();
        if (!isLoggedIn) return false;
        const now = Date.now();
        // Force re-login after 8 hours of inactivity
        if (now - lastActivity > SESSION_MS) {
          set({ isLoggedIn:false, currentUser:null });
          return false;
        }
        // Force re-login next day (midnight reset)
        const loginDate = new Date(loginTime).toDateString();
        const today = new Date().toDateString();
        if (loginDate !== today && now - loginTime > 60*60*1000) {
          // Different day AND more than 1 hour since login
          set({ isLoggedIn:false, currentUser:null });
          return false;
        }
        return true;
      },

      hasAccess: (module, level="view") => {
        const { currentUser, isLoggedIn } = get();
        if (!isLoggedIn||!currentUser) return false;
        if (currentUser.role==="admin") return true;
        const levels = ["none","view","edit","admin"];
        const userLevel = currentUser.access?.[module] ?? "none";
        return levels.indexOf(userLevel) >= levels.indexOf(level);
      },

      addUser: async (u) => {
        const id = "u" + Date.now();
        const access = u.access ?? DEFAULT_ACCESS[u.role] ?? DEFAULT_ACCESS.viewer;
        const newUser: AuthUser = { ...u, id, access };
        set(s=>({ users:[...s.users, newUser] }));
        await dbUpsert("app_users", id, newUser);
      },

      updateUser: async (id, fields) => {
        set(s=>({ users:s.users.map(u=>u.id===id?{...u,...fields}:u) }));
        const user = get().users.find(u=>u.id===id);
        if (user) await dbUpsert("app_users", id, user);
        if (get().currentUser?.id===id) set(s=>({ currentUser:s.users.find(u=>u.id===id)??s.currentUser }));
      },

      deleteUser: async (id) => {
        set(s=>({ users:s.users.filter(u=>u.id!==id) }));
        await dbDelete("app_users", id);
      },

      updateUserAccess: (id, fields) => { get().updateUser(id, fields); },
    }),
    { name:"burji-auth-v5", skipHydration:true }
  )
);
