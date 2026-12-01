/**
 * Fetch API wrapper with JWT Bearer injection, single-flight token refresh,
 * and standard { success, message, data, errors } envelope unwrapping.
 */

import { store } from "./store.js";

export class ApiError extends Error {
  constructor(message, { status = 0, errors = null, payload = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.payload = payload;
  }
}

let refreshPromise = null;

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  const refresh = store.getRefreshToken();
  if (!refresh) return null;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${store.getApiBase()}/accounts/auth/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });

      if (!response.ok) {
        store.clearSession();
        return null;
      }

      const json = await response.json();
      const tokens = json.data || json;
      if (tokens?.access) {
        store.setTokens(tokens.access, tokens.refresh || refresh);
        return tokens.access;
      }
      store.clearSession();
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request(method, path, { body = null, params = null, auth = true, retry = true } = {}) {
  const base = store.getApiBase();
  let url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? "" : "/"}${path}`;

  if (params && typeof params === "object") {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") sp.append(k, v);
    });
    const qs = sp.toString();
    if (qs) url += (url.includes("?") ? "&" : "?") + qs;
  }

  const headers = {};
  const isFormData = body instanceof FormData;
  if (!isFormData) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = store.getAccessToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : null,
  });

  if (response.status === 401 && auth && retry) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      return request(method, path, { body, params, auth, retry: false });
    }
    store.clearSession();
    if (!window.location.pathname.endsWith("index.html") && window.location.pathname !== "/") {
      window.location.href = "/index.html?reason=session_expired";
    }
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || (payload && payload.success === false)) {
    throw new ApiError(payload?.message || `HTTP ${response.status}`, {
      status: response.status,
      errors: payload?.errors || null,
      payload,
    });
  }

  return payload?.data !== undefined ? payload.data : payload;
}

export const api = {
  get: (path, options = {}) => request("GET", path, options),
  post: (path, body, options = {}) => request("POST", path, { ...options, body }),
  put: (path, body, options = {}) => request("PUT", path, { ...options, body }),
  patch: (path, body, options = {}) => request("PATCH", path, { ...options, body }),
  delete: (path, options = {}) => request("DELETE", path, options),
};

