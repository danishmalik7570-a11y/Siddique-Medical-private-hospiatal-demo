/**
 * Authentication, RBAC DOM enforcement, role impersonation, and inactivity logout.
 */

import { api } from "./api.js";
import { store } from "./store.js";
import { toast } from "./toast.js";
import { qsa } from "./utils.js";

const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
let inactivityTimer = null;

export const auth = {
  async login(username, password) {
    const data = await api.post(
      "/accounts/auth/login/",
      { username, password },
      { auth: false, retry: false }
    );
    store.setTokens(data.access, data.refresh);
    store.setUser(data.user);
    return data.user;
  },

  async logout({ silent = false } = {}) {
    const refresh = store.getRefreshToken();
    try {
      if (refresh && store.getAccessToken()) {
        await api.post("/accounts/auth/logout/", { refresh }, { retry: false });
      }
    } catch {
      // Ignore network/token errors during logout cleanup
    } finally {
      store.clearSession();
      if (!silent) {
        window.location.href = "/index.html";
      }
    }
  },

  async syncProfile() {
    const user = await api.get("/accounts/auth/me/");
    store.setUser(user);
    return user;
  },

  async impersonateRole(roleId) {
    const data = await api.post("/accounts/auth/impersonate-role/", { role_id: roleId });
    store.setTokens(data.access, data.refresh);
    store.setUser(data.user);
    return data.user;
  },

  async stopImpersonation() {
    const data = await api.post("/accounts/auth/stop-impersonation/", {});
    store.setTokens(data.access, data.refresh);
    store.setUser(data.user);
    return data.user;
  },

  applyRBAC(root = document) {
    qsa("[data-module]", root).forEach((el) => {
      const moduleCode = el.getAttribute("data-module");
      const actionCode = el.getAttribute("data-action") || "view";
      if (!store.hasPermission(moduleCode, actionCode)) {
        el.classList.add("hidden");
      } else {
        el.classList.remove("hidden");
      }
    });
  },

  startInactivityMonitor() {
    const resetTimer = () => {
      clearTimeout(inactivityTimer);
      inactivityTimer = setTimeout(async () => {
        toast.warning("Logged out due to 15 minutes of inactivity.");
        await this.logout();
      }, INACTIVITY_TIMEOUT_MS);
    };

    ["mousemove", "keydown", "click", "scroll", "touchstart"].forEach((evt) => {
      window.addEventListener(evt, resetTimer, { passive: true });
    });
    resetTimer();
  },
};

