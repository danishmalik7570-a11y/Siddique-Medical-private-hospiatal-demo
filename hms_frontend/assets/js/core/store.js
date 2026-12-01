/**
 * Client-side state store backed by localStorage for JWT tokens,
 * user profile, and UI preferences.
 */

export const DEMO_MODE = true;

const KEYS = {
  ACCESS: "smh_access_token",
  REFRESH: "smh_refresh_token",
  USER: "smh_user_profile",
  SIDEBAR_COLLAPSED: "smh_sidebar_collapsed",
  API_BASE: "smh_api_base",
};

export const store = {
  getApiBase() {
    const custom = localStorage.getItem(KEYS.API_BASE);
    if (custom) return custom.replace(/\/$/, "");
    // Call /api/v1 on the same domain (Vercel / Nginx / vercel dev); fallback to :8000 only on VS Code Live Server
    if (window.location.port === "5500") {
      return `${window.location.protocol}//${window.location.hostname}:8000/api/v1`;
    }
    return "/api/v1";
  },

  getAccessToken() {
    return localStorage.getItem(KEYS.ACCESS);
  },

  getRefreshToken() {
    return localStorage.getItem(KEYS.REFRESH);
  },

  setTokens(access, refresh) {
    if (access) localStorage.setItem(KEYS.ACCESS, access);
    if (refresh) localStorage.setItem(KEYS.REFRESH, refresh);
  },

  getUser() {
    const raw = localStorage.getItem(KEYS.USER);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  setUser(user) {
    if (user) {
      localStorage.setItem(KEYS.USER, JSON.stringify(user));
    } else {
      localStorage.removeItem(KEYS.USER);
    }
  },

  clearSession() {
    localStorage.removeItem(KEYS.ACCESS);
    localStorage.removeItem(KEYS.REFRESH);
    localStorage.removeItem(KEYS.USER);
  },

  isSidebarCollapsed() {
    return localStorage.getItem(KEYS.SIDEBAR_COLLAPSED) === "true";
  },

  setSidebarCollapsed(collapsed) {
    localStorage.setItem(KEYS.SIDEBAR_COLLAPSED, collapsed ? "true" : "false");
  },

  hasPermission(moduleCode, actionCode = "view") {
    const user = this.getUser();
    if (!user) return false;
    if (user.effective_role?.is_super_admin || (user.is_superuser && !user.is_impersonating)) {
      return true;
    }
    const modPerms = user.permissions?.[moduleCode];
    return Array.isArray(modPerms) && modPerms.includes(actionCode);
  },
};

