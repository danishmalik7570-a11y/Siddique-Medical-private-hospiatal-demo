/**
 * Main layout shell loader: injects sidebar & topbar components, enforces RBAC,
 * wires Super Admin role-impersonation preview, and starts inactivity logout.
 */

import { api } from "./core/api.js";
import { auth } from "./core/auth.js";
import { hydrateIcons } from "./core/icons.js";
import { guardPage } from "./core/router-guard.js";
import { DEMO_MODE, store } from "./core/store.js";
import { toast } from "./core/toast.js";
import { escapeHTML, qsa } from "./core/utils.js";

async function loadFragment(url, targetId) {
  const target = document.getElementById(targetId);
  if (!target) return;
  const resp = await fetch(url);
  if (resp.ok) {
    target.innerHTML = await resp.text();
  }
}

function highlightActiveNav() {
  const currentPath = window.location.pathname;
  qsa(".sidebar .nav-link").forEach((link) => {
    const href = link.getAttribute("href");
    if (href && currentPath.endsWith(href.replace(/^\//, ""))) {
      link.classList.add("active");
    }
  });
}

function bindSidebarControls() {
  const shell = document.querySelector(".app-shell");
  if (!shell) return;

  if (store.isSidebarCollapsed()) {
    shell.classList.add("sidebar-collapsed");
  }

  const toggleBtn = document.getElementById("sidebar-toggle-btn");
  const backdrop = document.getElementById("sidebar-backdrop");

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      if (window.innerWidth <= 768) {
        shell.classList.toggle("sidebar-mobile-open");
      } else {
        const collapsed = shell.classList.toggle("sidebar-collapsed");
        store.setSidebarCollapsed(collapsed);
      }
    });
  }

  if (backdrop) {
    backdrop.addEventListener("click", () => {
      shell.classList.remove("sidebar-mobile-open");
    });
  }
}

async function setupTopbarUserAndImpersonation(user) {
  const nameEl = document.getElementById("topbar-user-name");
  const roleEl = document.getElementById("topbar-user-role");
  const logoutBtn = document.getElementById("logout-btn");
  const banner = document.getElementById("impersonation-banner");
  const bannerRole = document.getElementById("impersonated-role-label");
  const stopBtn = document.getElementById("stop-impersonation-btn");
  const roleSelect = document.getElementById("impersonate-role-select");

  if (nameEl) nameEl.textContent = user.full_name;
  if (roleEl) roleEl.textContent = user.effective_role?.name || "Unassigned";

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => auth.logout());
  }

  if (user.is_impersonating && banner && bannerRole) {
    banner.classList.remove("hidden");
    bannerRole.textContent = user.effective_role?.name || "";
  }

  if (stopBtn) {
    stopBtn.addEventListener("click", async () => {
      try {
        await auth.stopImpersonation();
        toast.success("Returned to Super Admin view.");
        window.location.reload();
      } catch (err) {
        toast.error(err.message);
      }
    });
  }

  if (user.is_super_admin && !user.is_impersonating && roleSelect) {
    roleSelect.classList.remove("hidden");
    try {
      const rolesResp = await api.get("/accounts/roles/", { params: { page_size: 100 } });
      const roles = rolesResp.items || [];
      roleSelect.innerHTML = `<option value="">Preview Role...</option>` +
        roles
          .filter((r) => !r.is_super_admin)
          .map((r) => `<option value="${escapeHTML(r.id)}">${escapeHTML(r.name)}</option>`)
          .join("");

      roleSelect.addEventListener("change", async (e) => {
        const roleId = e.target.value;
        if (!roleId) return;
        try {
          await auth.impersonateRole(roleId);
          window.location.reload();
        } catch (err) {
          toast.error(err.message);
        }
      });
    } catch {
      roleSelect.classList.add("hidden");
    }
  }
}

function renderDemoBanner() {
  if (!DEMO_MODE || document.getElementById("demo-mode-banner")) return;
  const banner = document.createElement("div");
  banner.id = "demo-mode-banner";
  banner.className = "demo-banner no-print";
  banner.style.cssText =
    "background:#0f172a;color:#f8fafc;text-align:center;font-size:0.75rem;font-weight:600;padding:0.3rem 0.75rem;letter-spacing:0.02em;border-bottom:1px solid #1e293b;";
  banner.textContent = "Demo version, sample data only";
  document.body.prepend(banner);
}

export async function initShell(options = {}) {
  renderDemoBanner();
  const user = await guardPage(options);
  if (!user) return null;

  await Promise.all([
    loadFragment("/components/sidebar.html", "sidebar-mount"),
    loadFragment("/components/topbar.html", "topbar-mount"),
  ]);

  hydrateIcons(document);
  highlightActiveNav();
  bindSidebarControls();
  await setupTopbarUserAndImpersonation(user);
  auth.applyRBAC(document);
  auth.startInactivityMonitor();

  return user;
}

