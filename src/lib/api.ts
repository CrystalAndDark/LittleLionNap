export interface Account {
  id: number;
  username: string;
  phone: string;
  display_name: string;
  role: "admin" | "user";
  status: "pending" | "active" | "rejected" | "disabled";
  token_version: number;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
}

export interface Application {
  id: number;
  user_id: number;
  child_name: string;
  child_grade: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  review_note: string;
  reviewed_by: number | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface ApplicationView extends Application {
  username: string;
  display_name: string;
  phone: string;
}

export interface PagePermission {
  key: string;
  platform: "web" | "mp";
  name: string;
  route: string;
  grp: string;
  sort: number;
}

export interface Preset {
  id: number;
  name: string;
  page_keys: string[];
}

export interface UserView extends Account {
  page_keys: string[];
  wechat_bound: boolean;
}

export interface Me {
  account: Account;
  pages: string[];
  wechat_bound: boolean;
  application?: Application;
}

export interface AuthResult {
  token: string;
  account: Account;
  pages: string[];
}

const TOKEN_KEY = "littlelion.token";

const configuredBase = import.meta.env.VITE_API_BASE_URL || "";
const devBase = import.meta.env.VITE_DEV_API_BASE_URL || "http://127.0.0.1:8080";
const API_BASE = import.meta.env.DEV ? devBase : configuredBase;

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getToken(): string | null {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) {
    headers.set("Content-Type", "application/json");
  }
  const token = getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const detail = payload as { code?: string; message?: string } | null;
    throw new ApiError(
      response.status,
      detail?.code || "HTTP_ERROR",
      detail?.message || "请求失败，请稍后重试",
    );
  }
  return payload as T;
}

export const api = {
  login(username: string, password: string) {
    return request<AuthResult>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
  },

  register(input: {
    username: string;
    password: string;
    phone: string;
    display_name: string;
    child_name: string;
    child_grade: string;
    reason: string;
  }) {
    return request<{ account: Account; message: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  me() {
    return request<Me>("/api/auth/me");
  },

  logout() {
    return request<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
  },

  applications(status: string) {
    return request<{ items: ApplicationView[] }>(
      `/api/admin/applications?status=${encodeURIComponent(status)}`,
    );
  },

  review(
    id: number,
    input: { approve: boolean; note: string; page_keys: string[] },
  ) {
    return request<{ application: Application }>(`/api/admin/applications/${id}/review`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  users(params: { q: string; status: string }) {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (params.status) search.set("status", params.status);
    return request<{ items: UserView[] }>(`/api/admin/users?${search.toString()}`);
  },

  replacePages(id: number, pageKeys: string[]) {
    return request<{ ok: boolean }>(`/api/admin/users/${id}/pages`, {
      method: "PUT",
      body: JSON.stringify({ page_keys: pageKeys }),
    });
  },

  setStatus(id: number, status: "active" | "disabled") {
    return request<{ account: Account }>(`/api/admin/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },

  pages() {
    return request<{ items: PagePermission[] }>("/api/admin/pages");
  },

  presets() {
    return request<{ items: Preset[] }>("/api/admin/presets");
  },
};
