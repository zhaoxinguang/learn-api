import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import type { ApiErrorInfo, TokenResponse } from "@/types/api";

const ACCESS_TOKEN_KEY = "trackflow_access_token";
const REFRESH_TOKEN_KEY = "trackflow_refresh_token";

export const apiBaseURL = import.meta.env.VITE_API_BASE_URL || "/api";

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, access);
  localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export class ApiError extends Error implements ApiErrorInfo {
  status: number;
  requestId?: string;
  retryAfter?: number;

  constructor(info: ApiErrorInfo) {
    super(info.message);
    this.name = "ApiError";
    this.status = info.status;
    this.requestId = info.requestId;
    this.retryAfter = info.retryAfter;
  }
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (axios.isAxiosError(error)) {
    const err = error as AxiosError<{ message?: string; detail?: string; request_id?: string }>;
    const status = err.response?.status ?? 0;
    const data = err.response?.data;
    const headers = err.response?.headers;
    const requestId =
      data?.request_id ||
      (typeof headers?.["x-request-id"] === "string" ? headers["x-request-id"] : undefined);
    const retryHeader = headers?.["retry-after"];
    const retryAfter = retryHeader ? Number.parseInt(String(retryHeader), 10) : undefined;
    const message =
      data?.message ||
      data?.detail ||
      (status === 0 ? "无法连接服务器，请检查网络状态" : `请求失败 (HTTP ${status})`);
    return new ApiError({
      status,
      message,
      requestId,
      retryAfter: Number.isFinite(retryAfter) ? retryAfter : undefined,
    });
  }
  return new ApiError({ status: 0, message: error instanceof Error ? error.message : "未知错误" });
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export const apiClient = axios.create({
  baseURL: apiBaseURL,
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 单例刷新锁：避免多个并发 401 同时调用 /users/refresh 触发后端 GETDEL 竞态失败
let refreshPromise: Promise<string> | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

async function performTokenRefresh(): Promise<string> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    throw new Error("Missing refresh token");
  }
  const res = await axios.post<TokenResponse>(
    `${apiBaseURL}/users/refresh`,
    { refresh_token: refreshToken },
    { timeout: 10000 }
  );
  setTokens(res.data.access_token, res.data.refresh_token);
  return res.data.access_token;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const url = original?.url || "";
    const isAuthEndpoint =
      url.includes("/users/login") ||
      url.includes("/users/register") ||
      url.includes("/users/refresh") ||
      url.includes("/users/logout");

    if (status === 401 && original && !original._retry && !isAuthEndpoint && getRefreshToken()) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = performTokenRefresh().finally(() => {
            refreshPromise = null;
          });
        }
        const newAccessToken = await refreshPromise;
        original.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(original);
      } catch (refreshError) {
        clearTokens();
        unauthorizedHandler?.();
        return Promise.reject(normalizeApiError(refreshError));
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);
