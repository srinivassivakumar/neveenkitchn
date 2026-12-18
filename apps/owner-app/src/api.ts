import type { Menu, MenuUpdate } from "@nk/types";

// In the Android app this is the public https URL baked in at build time (VITE_API_URL).
// In the browser dev server it is empty, so requests go through the Vite proxy.
const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
const TOKEN_KEY = "nk_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}, auth = false): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers: { ...headers, ...(init.headers as object) } });
  } catch {
    throw new ApiError("Can't reach the server. Check your internet.", 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error ?? "Something went wrong", res.status);
  return body as T;
}

export async function login(username: string, password: string) {
  const { token } = await request<{ token: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  localStorage.setItem(TOKEN_KEY, token);
}

export const logout = async () => {
  try {
    await request("/api/auth/logout", { method: "POST" }, true);
  } finally {
    clearToken();
  }
};

export const fetchMenu = () => request<Menu>("/api/menu", { cache: "no-store" });
export const publishMenu = (update: MenuUpdate) =>
  request<Menu>("/api/menu", { method: "PUT", body: JSON.stringify(update) }, true);
export const changePassword = (currentPassword: string, newPassword: string) =>
  request("/api/auth/password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) }, true);
