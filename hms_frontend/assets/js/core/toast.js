/**
 * Lightweight accessible toast notifications.
 */

import { escapeHTML } from "./utils.js";

function ensureContainer() {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    document.body.appendChild(container);
  }
  return container;
}

export const toast = {
  show(message, type = "info", duration = 4000) {
    const container = ensureContainer();
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.setAttribute("role", "status");
    el.innerHTML = `
      <div>${escapeHTML(message)}</div>
      <button type="button" class="btn-ghost btn-sm" aria-label="Close">&times;</button>
    `;

    const closeBtn = el.querySelector("button");
    const dismiss = () => {
      el.remove();
    };
    closeBtn.addEventListener("click", dismiss);

    container.appendChild(el);
    if (duration > 0) {
      setTimeout(dismiss, duration);
    }
  },

  success(msg, duration) {
    this.show(msg, "success", duration);
  },

  error(msg, duration = 5500) {
    this.show(msg, "error", duration);
  },

  warning(msg, duration) {
    this.show(msg, "warning", duration);
  },

  info(msg, duration) {
    this.show(msg, "info", duration);
  },
};

