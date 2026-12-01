/**
 * Reusable modal dialog & destructive action confirmation prompt.
 */

import { escapeHTML } from "./utils.js";

export function openModal({ title, bodyHTML, footerHTML = "", onMount = null }) {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true" aria-label="${escapeHTML(title)}">
      <div class="modal-header">
        <h3 class="card-title">${escapeHTML(title)}</h3>
        <button type="button" class="btn btn-ghost btn-icon" data-modal-close aria-label="Close">&times;</button>
      </div>
      <div class="modal-body">${bodyHTML}</div>
      ${footerHTML ? `<div class="modal-footer">${footerHTML}</div>` : ""}
    </div>
  `;

  const close = () => {
    document.removeEventListener("keydown", onEsc);
    backdrop.remove();
  };

  const onEsc = (e) => {
    if (e.key === "Escape") close();
  };

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop || e.target.closest("[data-modal-close]")) {
      close();
    }
  });
  document.addEventListener("keydown", onEsc);
  document.body.appendChild(backdrop);

  if (typeof onMount === "function") {
    onMount(backdrop, close);
  }
  return { backdrop, close };
}

export function confirmAction({
  title = "Confirm Action",
  message = "Are you sure you want to proceed?",
  confirmText = "Confirm",
  confirmClass = "btn-danger",
} = {}) {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (val, close) => {
      if (resolved) return;
      resolved = true;
      close();
      resolve(val);
    };

    openModal({
      title,
      bodyHTML: `<p>${escapeHTML(message)}</p>`,
      footerHTML: `
        <button type="button" class="btn btn-secondary" data-confirm-cancel>Cancel</button>
        <button type="button" class="btn ${confirmClass}" data-confirm-ok>${escapeHTML(confirmText)}</button>
      `,
      onMount(backdrop, close) {
        backdrop.querySelector("[data-confirm-cancel]").addEventListener("click", () => finish(false, close));
        backdrop.querySelector("[data-confirm-ok]").addEventListener("click", () => finish(true, close));
      },
    });
  });
}

