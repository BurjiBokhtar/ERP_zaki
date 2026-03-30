"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { dbGetAll, dbUpsert, dbDelete, isConfigured } from "./supabase";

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
}

export const DEFAULT_ACCESS: Record<string, Record<ModuleKey, AccessLevel>> = {
  admin:      { crm:"admin", production:"admin", warehouse:"admin", finance:"admin", tasks:"admin", sms:"admin", log:"admin", users:"admin", settings:"admin" },
  office:     { crm:"edit",  production:"view",  warehouse:"view",  finance:"view",  tasks:"edit",  sms:"edit",  log:"view",  users:"none",  settings:"none" },
  production: { crm:"view",  production:"edit",  warehouse:"edit",  finance:"none",  tasks:"edit",  sms:"view",  log:"view",  users:"none",  settings:"none" },
  warehouse:  { crm:"view",  production:"view",  warehouse:"edit",  finance:"none",  tasks:"edit",  sms:"none",  log:"view",  users:"none",  settings:"none" },
  finance:    { crm:"view",  production:"view",  warehouse:"view",  finance:"admin", tasks:"edit",  sms:"none",  log:"view",  users:"none",  settings:"none" },
  viewer:     { crm:"view",  production:"view",  warehouse:"view",  finance:"view",  tasks:"view",  sms:"none",  log:"view",  users:"none",  settings:"none" },
};

// Fallback admin for when DB not configured yet
const FALLBACK_ADMIN: AuthUser = {
  id:"admin", name:"Администратор", initials:"АД", role:"admin",
  email:"admin@burji.tj", password:"admin123", isActive:true,
  access: DEFAULT_ACCESS.admin,
};

interface AuthStore {
  users: AuthUser[];
  currentUser: AuthUser | null;
  isLoggedIn: boolean;
  wrongAttempts: number;
  isLockedOut: boolean;
  lockoutUntil: number;
  lastActivity: number;
  sessionTimeout: number;

  loadUsers: () => Promise<void>;
  login: (email: string, password: string) => "ok"|"wrong"|"locked";
  logout: () => void;
  updateActivity: () => void;
  checkSession: () => boolean;
  hasAccess: (module: ModuleKey, level?: AccessLevel) => boolean;
  addUser: (u: Omit<AuthUser,"id">) => Promise<void>;
  updateUser: (id: string, fields: Partial<AuthUser>) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  // legacy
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
      sessionTimeout: 10,

      loadUsers: async () => {
        if (!isConfigured) return;
        const rows = await dbGetAll("app_users");
        if (rows.length > 0) {
          const users = rows.map((r:any) => r.data ?? r);
          set({ users });
        }
      },

      login: (email, password) => {
        const { isLockedOut, lockoutUntil, wrongAttempts, users } = get();
        if (isLockedOut && Date.now() < lockoutUntil) return "locked";
        if (isLockedOut && Date.now() >= lockoutUntil) set({ isLockedOut:false, wrongAttempts:0, lockoutUntil:0 });

        const user = users.find(u => u.email.toLowerCase()===email.toLowerCase() && u.password===password && u.isActive!==false);
        if (!user) {
          const attempts = wrongAttempts + 1;
          if (attempts >= 3) set({ wrongAttempts:attempts, isLockedOut:true, lockoutUntil:Date.now()+30*60*1000 });
          else set({ wrongAttempts:attempts });
          return "wrong";
        }
        set({ currentUser:user, isLoggedIn:true, wrongAttempts:0, isLockedOut:false, lastActivity:Date.now() });
        return "ok";
      },

      logout: () => set({ currentUser:null, isLoggedIn:false }),

      updateActivity: () => set({ lastActivity:Date.now() }),

      checkSession: () => {
        const { lastActivity, sessionTimeout, isLoggedIn } = get();
        if (!isLoggedIn) return false;
        if ((Date.now()-lastActivity)/60000 > sessionTimeout) {
          set({ isLoggedIn:false, currentUser:null });
          return false;
        }
        return true;
      },

      hasAccess: (module, level="view") => {
        const { currentUser, isLoggedIn } = get();
        if (!isLoggedIn||!currentUser) return false;
        // Admin role always has full access
        if (currentUser.role === "admin") return true;
        const levels = ["none","view","edit","admin"];
        const userLevel = currentUser.access?.[module] ?? "none";
        return levels.indexOf(userLevel) >= levels.indexOf(level);
      },

      addUser: async (u) => {
        const id = "u" + Date.now();
        const access = u.access ?? DEFAULT_ACCESS[u.role] ?? DEFAULT_ACCESS.viewer;
        const newUser:AuthUser = { ...u, id, access };
        set(s=>({ users:[...s.users, newUser] }));
        await dbUpsert("app_users", id, newUser);
      },

      updateUser: async (id, fields) => {
        set(s=>({ users:s.users.map(u=>u.id===id?{...u,...fields}:u) }));
        const user = get().users.find(u=>u.id===id);
        if (user) await dbUpsert("app_users", id, user);
        // Update currentUser if same
        if (get().currentUser?.id===id) set(s=>({ currentUser:s.users.find(u=>u.id===id)??s.currentUser }));
      },

      deleteUser: async (id) => {
        set(s=>({ users:s.users.filter(u=>u.id!==id) }));
        await dbDelete("app_users", id);
      },

      updateUserAccess: (id, fields) => {
        get().updateUser(id, fields);
      },
    }),
    { name:"burji-auth-v4", skipHydration:true }
  )
);
