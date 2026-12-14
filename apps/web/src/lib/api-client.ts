import {
  API_PREFIX,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type ErrorCode,
} from "@pulse/shared";

export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const INTERNAL_API_URL =
  process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiClientError extends Error {
  public readonly code: ErrorCode | "NETWORK_ERROR";
  public readonly status: number;
  public readonly details?: Record<string, unknown>;
  public readonly requestId?: string;

  constructor(
    code: ErrorCode | "NETWORK_ERROR",
    status: number,
    message: string,
    details?: Record<string, unknown>,
    requestId?: string,
  ) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
    this.requestId = requestId;
  }
}

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setInMemoryAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function isLocalHostname(urlOrHost: string): boolean {
  try {
    const host = urlOrHost.includes("://") ? new URL(urlOrHost).hostname : urlOrHost;
    return host === "localhost" || host === "127.0.0.1";
  } catch {
    return true;
  }
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${PUBLIC_API_URL}${API_PREFIX}/auth/refresh`, {
          method: "POST",
          credentials: "include",
        });
        if (!res.ok) {
          inMemoryAccessToken = null;
          return null;
        }
        const json = (await res.json()) as ApiSuccessResponse<{ accessToken: string }>;
        inMemoryAccessToken = json.data.accessToken;
        return inMemoryAccessToken;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  server?: boolean;
  skipAuthRetry?: boolean;
  cache?: RequestCache;
  next?: { revalidate?: number | false };
}

export async function apiFetchWithMeta<T, M = Record<string, unknown>>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<ApiSuccessResponse<T, M>> {
  const baseUrl = options.server ? INTERNAL_API_URL : PUBLIC_API_URL;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${baseUrl}${API_PREFIX}${normalizedPath}`;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(options.headers ?? {}),
  };

  if (!options.server && inMemoryAccessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: options.server ? undefined : "include",
      cache: options.cache,
      next: options.next,
    });
  } catch {
    throw new ApiClientError(
      "NETWORK_ERROR",
      0,
      "Tidak dapat terhubung ke server API. Periksa koneksi Anda.",
    );
  }

  if (
    response.status === 401 &&
    !options.server &&
    !options.skipAuthRetry &&
    !normalizedPath.startsWith("/auth/")
  ) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      return apiFetchWithMeta<T, M>(path, { ...options, skipAuthRetry: true });
    }
  }

  const text = await response.text();
  const parsed = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const errBody = parsed as ApiErrorResponse | null;
    throw new ApiClientError(
      errBody?.error?.code ?? "INTERNAL",
      response.status,
      errBody?.error?.message ?? `Permintaan gagal (${response.status}).`,
      errBody?.error?.details,
      errBody?.error?.requestId,
    );
  }

  return parsed as ApiSuccessResponse<T, M>;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const res = await apiFetchWithMeta<T>(path, options);
  return res.data;
}
