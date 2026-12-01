/**
 * Shared CR80 Front & Back Staff ID Card renderer for Siddique Medical Hospital.
 */

import { escapeHTML, formatDateDDMMYYYY } from "./utils.js";

export function buildPseudoQrSvg(token) {
  const safeToken = String(token || "SMH-QR-0000");
  let cells = "";
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const corner = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
      const hash = safeToken.charCodeAt((r * 9 + c) % safeToken.length) + r * 7 + c * 13;
      if (corner || hash % 2 === 0) {
        cells += `<rect x="${c * 8}" y="${r * 8}" width="7" height="7" fill="#0f2942"/>`;
      }
    }
  }
  return `<svg width="76" height="76" viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg">${cells}</svg>`;
}

export function renderIdCardFrontBackHTML(staff) {
  const initials = staff.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const cardStatus = staff.cardStatus || "Active";
  const validUntil = staff.validUntil || "2027-12-31";
  const avatarHTML = staff.photo
    ? `<img src="${escapeHTML(staff.photo)}" alt="${escapeHTML(staff.name)}" class="cr80-avatar" style="object-fit: cover;" />`
    : `<div class="cr80-avatar">${escapeHTML(initials)}</div>`;

  return `
    <div class="idcard-pair">
      <div class="cr80-card">
        <div class="cr80-header">
          <div>
            <div class="fw-600 text-xs">SIDDIQUE MEDICAL HOSPITAL</div>
            <div style="font-size: 0.62rem; color: #bae6fd;">FRONT &bull; OFFICIAL STAFF ID</div>
          </div>
          <span class="badge ${cardStatus === "Active" || cardStatus === "Reissued" ? "badge-info" : "badge-danger"}" style="font-size: 0.65rem;">
            ${escapeHTML(cardStatus)}
          </span>
        </div>
        <div class="cr80-body">
          ${avatarHTML}
          <div style="min-width: 0;">
            <div class="fw-600" style="color: var(--color-navy); font-size: 0.95rem;">${escapeHTML(staff.name)}</div>
            <div class="text-xs text-muted">${escapeHTML(staff.designation)}</div>
            <div class="text-xs mt-2"><strong>Dept:</strong> ${escapeHTML(staff.department)}</div>
            <div class="text-xs"><strong>ID:</strong> <span class="text-mono">${escapeHTML(staff.staffId)}</span></div>
            <div class="text-xs"><strong>Blood:</strong> <span class="text-danger fw-600">${escapeHTML(staff.bloodGroup || "O+")}</span></div>
          </div>
        </div>
        <div class="cr80-footer">
          <span>Joined: ${escapeHTML(formatDateDDMMYYYY(staff.joiningDate || "2024-01-01"))}</span>
          <span>Valid Thru: ${escapeHTML(formatDateDDMMYYYY(validUntil))}</span>
        </div>
      </div>

      <div class="cr80-card">
        <div class="cr80-header">
          <div>
            <div class="fw-600 text-xs">BACK &bull; QR ATTENDANCE &amp; VERIFY</div>
            <div style="font-size: 0.62rem; color: #bae6fd;">3-Floor Campus Security</div>
          </div>
          <div class="text-xs text-mono">${escapeHTML(staff.staffId)}</div>
        </div>
        <div class="cr80-body" style="justify-content: space-between;">
          <div style="max-width: 190px;">
            <div class="text-xs fw-600 mb-1" style="color: var(--color-navy);">Scan at Attendance Kiosk</div>
            <div class="text-xs text-muted">Shift: ${escapeHTML(staff.shift)}</div>
            <div class="text-xs text-muted mt-1">If found, return to HR / Super Admin Office, Siddique Medical Hospital.</div>
            <div class="text-xs text-mono mt-2" style="color: var(--color-primary);">${escapeHTML(staff.qrToken)}</div>
          </div>
          <div style="padding: 4px; border: 1px solid var(--color-border); border-radius: 6px; background: #fff;">
            ${buildPseudoQrSvg(staff.qrToken)}
          </div>
        </div>
        <div class="cr80-footer">
          <span>CNIC: ${escapeHTML(staff.cnic || "Verified")}</span>
          <span>Emergency: 1122</span>
        </div>
      </div>
    </div>
  `;
}

