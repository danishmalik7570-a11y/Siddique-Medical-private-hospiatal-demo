/**
 * Role-Tailored Overview Engine for Siddique Medical Hospital HMS.
 * Each role receives its own KPIs, Chart.js visualizations, and interactive tabs
 * strictly scoped to what that role is authorized to see (e.g., Doctor never sees
 * hospital revenue; Lab Tech sees samples & critical values; Cashier sees PKR ledger).
 */

import { api } from "../core/api.js";
import { buildTimeSeries, createOrUpdateChart, filterByDateRange, getRangeBounds } from "../core/charts.js";
import { DataTable } from "../core/datatable.js";
import { hmsData } from "../core/hms-data.js";
import { icon } from "../core/icons.js";
import { store } from "../core/store.js";
import { escapeHTML, formatDateDDMMYYYY, formatPKR } from "../core/utils.js";

const chartInstances = {};

function renderKpis(kpis) {
  const host = document.getElementById("overview-kpis");
  host.innerHTML = kpis
    .map(
      (k) => `
    <div class="kpi-card">
      <div>
        <div class="kpi-label">${escapeHTML(k.label)}</div>
        <div class="kpi-value" style="font-size: ${k.smallValue ? "1.25rem" : "1.5rem"};">${escapeHTML(k.value)}</div>
        <div class="text-xs ${k.subClass || "text-muted"} mt-2">${escapeHTML(k.sub || "")}</div>
      </div>
      <div class="kpi-icon">${icon(k.iconName, 22)}</div>
    </div>`
    )
    .join("");
}

function renderRoleTabs(tabs, initialState) {
  const tabsBar = document.getElementById("role-tabs-bar");
  const tabBody = document.getElementById("role-tab-body");
  if (!tabs.length) {
    tabsBar.innerHTML = "";
    tabBody.innerHTML = "";
    return;
  }

  let activeId = initialState?.activeTabId || tabs[0].id;
  if (!tabs.some((t) => t.id === activeId)) activeId = tabs[0].id;

  const draw = () => {
    tabsBar.innerHTML = tabs
      .map(
        (t) => `
      <button type="button" class="tab-btn ${t.id === activeId ? "active" : ""}" data-role-tab="${escapeHTML(t.id)}">
        ${escapeHTML(t.label)}
        ${t.badge !== undefined ? `<span class="badge badge-neutral" style="margin-left: 4px;">${escapeHTML(t.badge)}</span>` : ""}
      </button>`
      )
      .join("");

    const activeTab = tabs.find((t) => t.id === activeId);
    tabBody.innerHTML = activeTab ? activeTab.render() : "";
    if (activeTab?.onMount) activeTab.onMount();
  };

  tabsBar.onclick = (e) => {
    const btn = e.target.closest("[data-role-tab]");
    if (!btn) return;
    activeId = btn.dataset.roleTab;
    if (initialState) initialState.activeTabId = activeId;
    draw();
  };

  draw();
}

function tableHTML(headers, rows, emptyMsg = "No records found.") {
  if (!rows.length) {
    return `<div class="empty-state">${escapeHTML(emptyMsg)}</div>`;
  }
  return `
    <div class="table-responsive">
      <table class="data-table">
        <thead><tr>${headers.map((h) => `<th>${escapeHTML(h)}</th>`).join("")}</tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>
    </div>`;
}

function buildRoleDashboard(roleSlug, { period, start, end }, tabState) {
  const db = hmsData.getAll();
  const bounds = getRangeBounds(period, start, end);
  const series = buildTimeSeries(period, db, bounds.start, bounds.end);
  const periodInvoices = filterByDateRange(db.invoices, "date", bounds.start, bounds.end);

  const chart1Title = document.getElementById("chart-1-title");
  const chart2Title = document.getElementById("chart-2-title");
  const chart3Wrap = document.getElementById("chart-3-wrap");
  const chartsGrid = document.getElementById("secondary-charts-grid");

  // Reset layout helper
  chart3Wrap.classList.remove("hidden");
  chartsGrid.className = "grid grid-2";

  // -----------------------------------------------------------------------
  // 1. DOCTOR OVERVIEW (Clinical only — NO financial revenue exposed)
  // -----------------------------------------------------------------------
  if (roleSlug === "doctor") {
    document.getElementById("overview-subtitle").textContent = "Clinical Queue (Vitals Done), Ward Rounds & Diagnostics Workbench";
    const ready = db.opdQueue.filter((q) => q.status === "Ready for Doctor");
    const active = db.opdQueue.filter((q) => q.status === "In Consultation");
    const occupiedBeds = db.beds.filter((b) => b.status === "occupied");
    const readyResults = db.labOrders.filter((l) => ["Result Entered", "Verified"].includes(l.status));

    renderKpis([
      { label: "Ready for Doctor", value: ready.length, sub: "Vitals completed by Nurse", subClass: "text-success", iconName: "clock" },
      { label: "In Consultation", value: active.length, sub: `Now Calling: ${db.activeCall?.token || "—"}`, iconName: "opd" },
      { label: "IPD Admitted", value: occupiedBeds.length, sub: "Across 3 floors", iconName: "ipd" },
      { label: "Results Ready", value: readyResults.length, sub: `${db.labOrders.filter((l) => l.critical).length} critical flag(s)`, subClass: "text-danger", iconName: "laboratory" },
    ]);

    chart1Title.textContent = "Patient Consultations & Ward Visits";
    chart2Title.textContent = "OPD Queue & Diagnostic Status";

    createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
      type: "line",
      data: {
        labels: series.labels,
        datasets: [
          { label: "OPD Consultations", data: series.visits, borderColor: "#0d7377", backgroundColor: "rgba(13,115,119,0.14)", fill: true, tension: 0.35 },
          { label: "IPD Rounds", data: series.visits.map((v) => Math.max(2, Math.round(v * 0.35))), borderColor: "#0f2942", tension: 0.35 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    });

    createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
      type: "bar",
      data: {
        labels: ["Vitals Pending", "Ready for Doctor", "Consulting", "Completed"],
        datasets: [{
          label: "OPD Patients",
          data: [
            db.opdQueue.filter((q) => ["Checked In", "Waiting for Vitals"].includes(q.status)).length,
            ready.length,
            active.length,
            db.opdQueue.filter((q) => q.status === "Completed").length,
          ],
          backgroundColor: ["#b45309", "#0369a1", "#b91c1c", "#15803d"],
          borderRadius: 6,
        }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, title: { display: true, text: "Today's OPD Queue" } } },
    });

    createOrUpdateChart(chartInstances, "c3", "overview-chart-3", {
      type: "doughnut",
      data: {
        labels: ["Lab Ready", "Lab Pending", "Scans Signed"],
        datasets: [{
          data: [readyResults.length, db.labOrders.length - readyResults.length, db.radiologyOrders.filter((r) => r.status === "Signed Off").length],
          backgroundColor: ["#0d7377", "#b45309", "#0f2942"],
        }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display: true, text: "Diagnostics Status" }, legend: { position: "bottom" } } },
    });

    renderRoleTabs([
      {
        id: "doc-opd",
        label: "My OPD Queue",
        badge: db.opdQueue.length,
        render: () => tableHTML(
          ["Token", "Patient (MRN)", "Vitals", "Diagnosis", "Status", "Action"],
          db.opdQueue.map((q) => `
            <tr>
              <td class="text-mono fw-600">${escapeHTML(q.token)}</td>
              <td><div class="fw-600">${escapeHTML(q.patientName)}</div><div class="text-xs text-muted">${escapeHTML(q.mrn)}</div></td>
              <td class="text-xs">${escapeHTML(q.bp || "—")} / ${escapeHTML(q.temp || "—")}</td>
              <td>${escapeHTML(q.diagnosis || "Pending")}</td>
              <td><span class="badge ${q.status === "Completed" ? "badge-success" : "badge-warning"}">${escapeHTML(q.status)}</span></td>
              <td><a href="/pages/opd/queue.html" class="btn btn-primary btn-sm">Open Consult</a></td>
            </tr>`)
        ),
      },
      {
        id: "doc-ipd",
        label: "IPD Ward Patients",
        badge: occupiedBeds.length,
        render: () => tableHTML(
          ["Bed", "Floor / Ward", "Patient (MRN)", "Admitted", "Action"],
          occupiedBeds.map((b) => `
            <tr>
              <td class="text-mono fw-600">${escapeHTML(b.code)}</td>
              <td>${escapeHTML(b.floor)} &bull; ${escapeHTML(b.ward)}</td>
              <td><div class="fw-600">${escapeHTML(b.patientName)}</div><div class="text-xs text-muted">${escapeHTML(b.mrn)}</div></td>
              <td>${escapeHTML(formatDateDDMMYYYY(b.admittedOn))}</td>
              <td><a href="/pages/ipd/bed-map.html" class="btn btn-secondary btn-sm">Ward Round</a></td>
            </tr>`)
        ),
      },
      {
        id: "doc-labs",
        label: "Lab & Scan Results",
        badge: db.labOrders.length + db.radiologyOrders.length,
        render: () => tableHTML(
          ["Order No", "Type", "Patient", "Findings / Result", "Status"],
          [
            ...db.labOrders.map((l) => `<tr><td class="text-mono">${escapeHTML(l.labNo)}</td><td>Lab: ${escapeHTML(l.testName)}</td><td>${escapeHTML(l.patientName)}</td><td>${l.critical ? '<span class="badge badge-danger">CRITICAL</span> ' : ""}${escapeHTML(l.resultSummary || "Pending")}</td><td><span class="badge badge-info">${escapeHTML(l.status)}</span></td></tr>`),
            ...db.radiologyOrders.map((r) => `<tr><td class="text-mono">${escapeHTML(r.scanNo)}</td><td>Scan: ${escapeHTML(r.scanType)}</td><td>${escapeHTML(r.patientName)}</td><td>${escapeHTML(r.findings || "Scheduled")}</td><td><span class="badge badge-info">${escapeHTML(r.status)}</span></td></tr>`),
          ]
        ),
      },
    ], tabState);
    return;
  }

  // -----------------------------------------------------------------------
  // 2. NURSE OVERVIEW (Ward Care & Bed Map — NO Revenue)
  // -----------------------------------------------------------------------
  if (roleSlug === "nurse") {
    document.getElementById("overview-subtitle").textContent = "Nursing Station, Bed Readiness & Patient Vitals";
    const occupied = db.beds.filter((b) => b.status === "occupied");
    const avail = db.beds.filter((b) => b.status === "available");
    const cleaning = db.beds.filter((b) => b.status === "cleaning");

    renderKpis([
      { label: "Occupied Beds", value: occupied.length, sub: "Active inpatients", iconName: "ipd" },
      { label: "Available Beds", value: avail.length, sub: "Ready for admission", subClass: "text-success", iconName: "check" },
      { label: "Needs Cleaning", value: cleaning.length, sub: "Turnaround required", subClass: "text-warning", iconName: "clock" },
      { label: "Nursing Notes", value: db.wardNotes.length, sub: "Recorded rounds & vitals", iconName: "activity" },
    ]);

    chart1Title.textContent = "Bed Occupancy by Hospital Floor";
    chart2Title.textContent = "Bed Readiness Breakdown";
    chart3Wrap.classList.add("hidden");
    chartsGrid.className = "grid";

    const floors = ["Floor 1", "Floor 2", "Floor 3"];
    createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
      type: "bar",
      data: {
        labels: floors,
        datasets: [
          { label: "Occupied", data: floors.map((f) => db.beds.filter((b) => b.floor === f && b.status === "occupied").length), backgroundColor: "#b91c1c", borderRadius: 4 },
          { label: "Available", data: floors.map((f) => db.beds.filter((b) => b.floor === f && b.status === "available").length), backgroundColor: "#15803d", borderRadius: 4 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    });

    createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
      type: "doughnut",
      data: {
        labels: ["Occupied", "Available", "Cleaning", "Reserved", "Maint"],
        datasets: [{
          data: [occupied.length, avail.length, cleaning.length, db.beds.filter((b) => b.status === "reserved").length, db.beds.filter((b) => b.status === "maintenance").length],
          backgroundColor: ["#b91c1c", "#15803d", "#b45309", "#0369a1", "#64748b"],
        }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } },
    });

    const vitalsPending = db.opdQueue.filter((q) => ["Checked In", "Waiting for Vitals"].includes(q.status));
    renderRoleTabs([
      {
        id: "nurse-vitals",
        label: "OPD Vitals Intake",
        badge: vitalsPending.length,
        render: () => tableHTML(
          ["Token", "Patient (MRN)", "Doctor", "Stage", "Action"],
          vitalsPending.map((q) => `<tr><td class="text-mono fw-600">${escapeHTML(q.token)}</td><td>${escapeHTML(q.patientName)} (${escapeHTML(q.mrn)})</td><td>${escapeHTML(q.doctor)}</td><td><span class="badge badge-warning">${escapeHTML(q.status)}</span></td><td><a href="/pages/opd/queue.html" class="btn btn-primary btn-sm">Record Vitals &amp; Send</a></td></tr>`),
          "All waiting OPD patients have vitals recorded."
        ),
      },
      {
        id: "nurse-beds",
        label: "Admitted Ward Patients",
        badge: occupied.length,
        render: () => tableHTML(
          ["Bed", "Floor / Ward", "Patient (MRN)", "Doctor", "Action"],
          occupied.map((b) => `<tr><td class="text-mono fw-600">${escapeHTML(b.code)}</td><td>${escapeHTML(b.floor)} &bull; ${escapeHTML(b.ward)}</td><td>${escapeHTML(b.patientName)} (${escapeHTML(b.mrn)})</td><td>${escapeHTML(b.doctor)}</td><td><a href="/pages/ipd/bed-map.html" class="btn btn-primary btn-sm">Add Vitals / Note</a></td></tr>`)
        ),
      },
      {
        id: "nurse-notes",
        label: "Ward Notes Log",
        badge: db.wardNotes.length,
        render: () => tableHTML(
          ["Date", "Bed", "MRN", "Type", "Author", "Note"],
          db.wardNotes.map((n) => `<tr><td>${escapeHTML(formatDateDDMMYYYY(n.date))}</td><td class="text-mono">${escapeHTML(n.bedCode)}</td><td class="text-mono">${escapeHTML(n.mrn)}</td><td><span class="badge badge-info">${escapeHTML(n.type)}</span></td><td>${escapeHTML(n.author)}</td><td>${escapeHTML(n.note)}</td></tr>`)
        ),
      },
    ], tabState);
    return;
  }

  // -----------------------------------------------------------------------
  // 3. LAB TECHNICIAN OVERVIEW (Diagnostics Only — NO Revenue)
  // -----------------------------------------------------------------------
  if (roleSlug === "lab_technician") {
    document.getElementById("overview-subtitle").textContent = "Laboratory Samples, Result Entry & Critical Value Monitor";
    const pending = db.labOrders.filter((l) => ["Ordered", "Sample Collected", "In Process"].includes(l.status));
    const entered = db.labOrders.filter((l) => l.status === "Result Entered");
    const verified = db.labOrders.filter((l) => l.status === "Verified");
    const critical = db.labOrders.filter((l) => l.critical);

    renderKpis([
      { label: "Pending Samples", value: pending.length, sub: "Awaiting result entry", iconName: "clock" },
      { label: "Awaiting Verification", value: entered.length, sub: "Ready for sign-off", iconName: "laboratory" },
      { label: "Verified Reports", value: verified.length, sub: "Ready for print", subClass: "text-success", iconName: "check" },
      { label: "Critical Alerts", value: critical.length, sub: "Immediate physician notice", subClass: "text-danger", iconName: "activity" },
    ]);

    chart1Title.textContent = "Sample Processing Trend";
    chart2Title.textContent = "Lab Workflow Stage Breakdown";
    chart3Wrap.classList.add("hidden");
    chartsGrid.className = "grid";

    createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
      type: "line",
      data: {
        labels: series.labels,
        datasets: [{ label: "Lab Tests Processed", data: series.visits.map((v) => Math.max(3, Math.round(v * 0.7))), borderColor: "#0d7377", backgroundColor: "rgba(13,115,119,0.14)", fill: true, tension: 0.35 }],
      },
      options: { responsive: true, maintainAspectRatio: false },
    });

    createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
      type: "doughnut",
      data: {
        labels: ["Pending / Sample", "Result Entered", "Verified"],
        datasets: [{ data: [pending.length, entered.length, verified.length], backgroundColor: ["#0369a1", "#b45309", "#15803d"] }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } },
    });

    renderRoleTabs([
      {
        id: "lab-work",
        label: "Active Lab Worklist",
        badge: db.labOrders.length,
        render: () => tableHTML(
          ["Lab No", "Patient (MRN)", "Test", "Sample", "Status", "Action"],
          db.labOrders.map((l) => `<tr><td class="text-mono fw-600">${escapeHTML(l.labNo)}</td><td>${escapeHTML(l.patientName)} (${escapeHTML(l.mrn)})</td><td>${escapeHTML(l.testName)}</td><td>${escapeHTML(l.sampleType)}</td><td><span class="badge badge-info">${escapeHTML(l.status)}</span></td><td><a href="/pages/lab/orders.html" class="btn btn-primary btn-sm">Open Workbench</a></td></tr>`)
        ),
      },
      {
        id: "lab-crit",
        label: "Critical Values",
        badge: critical.length,
        render: () => tableHTML(
          ["Lab No", "Patient", "Test", "Result"],
          critical.map((l) => `<tr><td class="text-mono">${escapeHTML(l.labNo)}</td><td>${escapeHTML(l.patientName)}</td><td>${escapeHTML(l.testName)}</td><td class="text-danger fw-600">${escapeHTML(l.resultSummary)}</td></tr>`),
          "No critical values flagged."
        ),
      },
    ], tabState);
    return;
  }

  // -----------------------------------------------------------------------
  // 4. RADIOLOGIST / SONOGRAPHER OVERVIEW
  // -----------------------------------------------------------------------
  if (roleSlug === "radiologist_sonographer") {
    document.getElementById("overview-subtitle").textContent = "Ultrasound & Radiology Reporting Queue";
    const sched = db.radiologyOrders.filter((r) => r.status !== "Signed Off");
    const signed = db.radiologyOrders.filter((r) => r.status === "Signed Off");

    renderKpis([
      { label: "Scheduled / Draft", value: sched.length, sub: "Awaiting report sign-off", iconName: "clock" },
      { label: "Signed-Off Reports", value: signed.length, sub: "Completed studies", subClass: "text-success", iconName: "check" },
      { label: "Total Scans", value: db.radiologyOrders.length, sub: "Ultrasound & X-Ray", iconName: "radiology" },
      { label: "Active Patients", value: db.patients.length, sub: "Registered MRNs", iconName: "patients" },
    ]);

    chart1Title.textContent = "Imaging Studies Trend";
    chart2Title.textContent = "Report Completion";
    chart3Wrap.classList.add("hidden");
    chartsGrid.className = "grid";

    createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
      type: "bar",
      data: { labels: series.labels, datasets: [{ label: "Scans", data: series.visits.map((v) => Math.max(2, Math.round(v * 0.4))), backgroundColor: "#0f2942", borderRadius: 6 }] },
      options: { responsive: true, maintainAspectRatio: false },
    });

    createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
      type: "doughnut",
      data: { labels: ["Scheduled/Draft", "Signed Off"], datasets: [{ data: [sched.length, signed.length], backgroundColor: ["#b45309", "#15803d"] }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } },
    });

    renderRoleTabs([
      {
        id: "rad-queue",
        label: "Imaging Worklist",
        badge: db.radiologyOrders.length,
        render: () => tableHTML(
          ["Scan No", "Patient (MRN)", "Study", "Findings", "Status", "Action"],
          db.radiologyOrders.map((r) => `<tr><td class="text-mono">${escapeHTML(r.scanNo)}</td><td>${escapeHTML(r.patientName)} (${escapeHTML(r.mrn)})</td><td>${escapeHTML(r.scanType)}</td><td>${escapeHTML(r.findings || "Pending")}</td><td><span class="badge badge-info">${escapeHTML(r.status)}</span></td><td><a href="/pages/radiology/orders.html" class="btn btn-primary btn-sm">Write Report</a></td></tr>`)
        ),
      },
    ], tabState);
    return;
  }

  // -----------------------------------------------------------------------
  // 5. PHARMACIST OVERVIEW
  // -----------------------------------------------------------------------
  if (roleSlug === "pharmacist") {
    document.getElementById("overview-subtitle").textContent = "Pharmacy POS, Doctor Prescriptions & FEFO Stock Health";
    const lowStock = db.medicines.filter((m) => m.stock <= m.minStock);
    const pendingRx = (db.prescriptions || []).filter((r) => r.status === "Pending");
    const posSalesTotal = db.pharmacySales.reduce((s, x) => s + Number(x.total || 0), 0);

    renderKpis([
      { label: "POS Sales (PKR)", value: formatPKR(posSalesTotal), smallValue: true, sub: `${db.pharmacySales.length} receipt(s)`, subClass: "text-success", iconName: "billing" },
      { label: "Pending Doctor Rx", value: pendingRx.length, sub: "Ready to load in POS", iconName: "opd" },
      { label: "Low-Stock Alerts", value: lowStock.length, sub: "Reorder required", subClass: "text-danger", iconName: "activity" },
      { label: "Medicine SKUs", value: db.medicines.length, sub: "Active batches", iconName: "pharmacy" },
    ]);

    chart1Title.textContent = "Dispensing Volume Trend";
    chart2Title.textContent = "Stock Levels by Medicine";
    chart3Wrap.classList.add("hidden");
    chartsGrid.className = "grid";

    createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
      type: "line",
      data: { labels: series.labels, datasets: [{ label: "Prescriptions Dispensed", data: series.visits, borderColor: "#0d7377", fill: true, backgroundColor: "rgba(13,115,119,0.14)", tension: 0.3 }] },
      options: { responsive: true, maintainAspectRatio: false },
    });

    createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
      type: "bar",
      data: { labels: db.medicines.map((m) => m.brand.split(" ")[0]), datasets: [{ label: "Units in Stock", data: db.medicines.map((m) => m.stock), backgroundColor: db.medicines.map((m) => m.stock <= m.minStock ? "#b91c1c" : "#15803d"), borderRadius: 5 }] },
      options: { responsive: true, maintainAspectRatio: false },
    });

    renderRoleTabs([
      {
        id: "ph-rx",
        label: "Pending Doctor Rx",
        badge: pendingRx.length,
        render: () => tableHTML(
          ["Rx No", "Patient (MRN)", "Doctor", "Medicines", "Action"],
          pendingRx.map((r) => `<tr><td class="text-mono fw-600">${escapeHTML(r.rxNo)}</td><td>${escapeHTML(r.patientName)} (${escapeHTML(r.mrn)})</td><td>${escapeHTML(r.doctor)}</td><td class="text-xs">${r.items.map((i) => `${escapeHTML(i.brand)} &times; ${i.qty}`).join(", ")}</td><td><a href="/pages/pharmacy/dispense.html" class="btn btn-primary btn-sm">Open in POS</a></td></tr>`),
          "No pending prescriptions."
        ),
      },
      {
        id: "ph-low",
        label: "Low-Stock Watch",
        badge: lowStock.length,
        render: () => tableHTML(
          ["Medicine", "Batch", "Expiry", "Stock", "Min Level", "Action"],
          lowStock.map((m) => `<tr><td class="fw-600">${escapeHTML(m.brand)}</td><td class="text-mono">${escapeHTML(m.batch)}</td><td>${escapeHTML(formatDateDDMMYYYY(m.expiry))}</td><td class="text-danger fw-600">${m.stock}</td><td>${m.minStock}</td><td><a href="/pages/pharmacy/dispense.html" class="btn btn-primary btn-sm">Receive GRN</a></td></tr>`),
          "All medicines are above minimum stock levels."
        ),
      },
      {
        id: "ph-sales",
        label: "Recent Dispensing",
        badge: db.pharmacySales.length,
        render: () => tableHTML(
          ["Date", "MRN", "Patient", "Medicine", "Qty", "Total (PKR)"],
          db.pharmacySales.map((s) => `<tr><td>${escapeHTML(formatDateDDMMYYYY(s.date))}</td><td class="text-mono">${escapeHTML(s.mrn)}</td><td>${escapeHTML(s.patientName)}</td><td>${escapeHTML(s.medicine)}</td><td>${s.qty}</td><td>${escapeHTML(formatPKR(s.total))}</td></tr>`)
        ),
      },
    ], tabState);
    return;
  }

  // -----------------------------------------------------------------------
  // 6. HR OFFICER OVERVIEW (Staff, QR Attendance & Payroll — NO Clinical Data)
  // -----------------------------------------------------------------------
  if (roleSlug === "hr_officer") {
    document.getElementById("overview-subtitle").textContent = "Staff Directory, QR Kiosk Attendance & Monthly Payroll";
    const totalPayroll = db.staff.reduce((s, st) => s + Number(st.salary || 0), 0);
    const lateCount = db.attendanceLogs.filter((a) => String(a.status).toLowerCase().includes("late")).length;

    renderKpis([
      { label: "Active Staff", value: db.staff.length, sub: "All shifts & departments", iconName: "hr" },
      { label: "Checked In Today", value: db.attendanceLogs.length, sub: "QR verified scans", subClass: "text-success", iconName: "attendance" },
      { label: "Late Arrivals", value: lateCount, sub: "Flagged by shift rules", subClass: "text-warning", iconName: "clock" },
      { label: "Monthly Payroll", value: formatPKR(totalPayroll), smallValue: true, sub: "Gross salary commitment", iconName: "billing" },
    ]);

    chart1Title.textContent = "Daily Attendance Trend";
    chart2Title.textContent = "Staff by Department";
    chart3Wrap.classList.add("hidden");
    chartsGrid.className = "grid";

    createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
      type: "bar",
      data: { labels: series.labels, datasets: [{ label: "Staff Present", data: series.labels.map((_, i) => Math.max(3, db.staff.length - (i % 2))), backgroundColor: "#0d7377", borderRadius: 5 }] },
      options: { responsive: true, maintainAspectRatio: false },
    });

    const deptCounts = {};
    db.staff.forEach((s) => { deptCounts[s.department] = (deptCounts[s.department] || 0) + 1; });
    createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
      type: "doughnut",
      data: { labels: Object.keys(deptCounts), datasets: [{ data: Object.values(deptCounts), backgroundColor: ["#0d7377", "#0f2942", "#0369a1", "#15803d", "#b45309"] }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } },
    });

    renderRoleTabs([
      {
        id: "hr-att",
        label: "Today's QR Attendance",
        badge: db.attendanceLogs.length,
        render: () => tableHTML(
          ["Staff ID", "Name", "Department", "Direction", "Time", "Status"],
          db.attendanceLogs.map((a) => `<tr><td class="text-mono">${escapeHTML(a.staffId)}</td><td>${escapeHTML(a.name)}</td><td>${escapeHTML(a.department)}</td><td><span class="badge badge-success">${escapeHTML(a.type)}</span></td><td class="text-mono">${escapeHTML(a.time)}</td><td>${escapeHTML(a.status)}</td></tr>`)
        ),
      },
      {
        id: "hr-staff",
        label: "Staff & Payroll",
        badge: db.staff.length,
        render: () => tableHTML(
          ["Staff ID", "Name", "Designation", "Shift", "Monthly Salary", "ID Card"],
          db.staff.map((s) => `<tr><td class="text-mono">${escapeHTML(s.staffId)}</td><td>${escapeHTML(s.name)}</td><td>${escapeHTML(s.designation)}</td><td>${escapeHTML(s.shift)}</td><td>${escapeHTML(formatPKR(s.salary))}</td><td><a href="/pages/idcards/generate.html" class="btn btn-secondary btn-sm">View ID</a></td></tr>`)
        ),
      },
    ], tabState);
    return;
  }

  // -----------------------------------------------------------------------
  // 7. CASHIER / ACCOUNTANT OVERVIEW
  // -----------------------------------------------------------------------
  if (roleSlug === "cashier_accountant") {
    document.getElementById("overview-subtitle").textContent = "Patient Ledger, PKR Collections & Daily Cash Closing";
    const gross = periodInvoices.reduce((s, i) => s + Number(i.total || 0), 0);
    const paid = periodInvoices.reduce((s, i) => s + Number(i.paid || 0), 0);
    const due = Math.max(0, gross - paid);

    renderKpis([
      { label: "Collected (PKR)", value: formatPKR(paid), smallValue: true, sub: `${periodInvoices.length} invoice(s)`, subClass: "text-success", iconName: "billing" },
      { label: "Gross Billed", value: formatPKR(gross), smallValue: true, sub: "In selected period", iconName: "trendingUp" },
      { label: "Pending Dues", value: formatPKR(due), smallValue: true, sub: "Receivable balance", subClass: "text-danger", iconName: "clock" },
      { label: "Open Invoices", value: db.invoices.filter((i) => i.status !== "Paid").length, sub: "Awaiting settlement", iconName: "reports" },
    ]);

    chart1Title.textContent = "PKR Collection Trend";
    chart2Title.textContent = "Department Billing & Payment Status";
    createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
      type: "line",
      data: { labels: series.labels, datasets: [{ label: "PKR Collected", data: series.revenue, borderColor: "#0d7377", backgroundColor: "rgba(13,115,119,0.14)", fill: true, tension: 0.35 }] },
      options: { responsive: true, maintainAspectRatio: false },
    });

    const deptTotals = { OPD: 0, IPD: 0, Lab: 0, Radiology: 0, Pharmacy: 0 };
    periodInvoices.forEach((inv) => { deptTotals[inv.department] = (deptTotals[inv.department] || 0) + Number(inv.paid || 0); });
    createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
      type: "bar",
      data: { labels: Object.keys(deptTotals), datasets: [{ label: "PKR", data: Object.values(deptTotals), backgroundColor: "#0f2942", borderRadius: 5 }] },
      options: { responsive: true, maintainAspectRatio: false },
    });

    createOrUpdateChart(chartInstances, "c3", "overview-chart-3", {
      type: "doughnut",
      data: {
        labels: ["Paid", "Partial / Pending"],
        datasets: [{ data: [db.invoices.filter((i) => i.status === "Paid").length, db.invoices.filter((i) => i.status !== "Paid").length], backgroundColor: ["#15803d", "#b45309"] }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } },
    });

    renderRoleTabs([
      {
        id: "cash-dues",
        label: "Pending / Partial Invoices",
        badge: db.invoices.filter((i) => i.status !== "Paid").length,
        render: () => tableHTML(
          ["Invoice No", "Patient (MRN)", "Dept", "Total", "Paid", "Due", "Action"],
          db.invoices.filter((i) => i.status !== "Paid").map((i) => `<tr><td class="text-mono">${escapeHTML(i.invoiceNo)}</td><td>${escapeHTML(i.patientName)} (${escapeHTML(i.mrn)})</td><td>${escapeHTML(i.department)}</td><td>${escapeHTML(formatPKR(i.total))}</td><td>${escapeHTML(formatPKR(i.paid))}</td><td class="text-danger fw-600">${escapeHTML(formatPKR(i.total - i.paid))}</td><td><a href="/pages/billing/invoices.html" class="btn btn-primary btn-sm">Collect</a></td></tr>`)
        ),
      },
      {
        id: "cash-all",
        label: "All Period Invoices",
        badge: periodInvoices.length,
        render: () => tableHTML(
          ["Invoice No", "Date", "Patient", "Total", "Paid", "Status"],
          periodInvoices.map((i) => `<tr><td class="text-mono">${escapeHTML(i.invoiceNo)}</td><td>${escapeHTML(formatDateDDMMYYYY(i.date))}</td><td>${escapeHTML(i.patientName)}</td><td>${escapeHTML(formatPKR(i.total))}</td><td>${escapeHTML(formatPKR(i.paid))}</td><td><span class="badge ${i.status === "Paid" ? "badge-success" : "badge-warning"}">${escapeHTML(i.status)}</span></td></tr>`)
        ),
      },
    ], tabState);
    return;
  }

  // -----------------------------------------------------------------------
  // 8. RECEPTIONIST OVERVIEW
  // -----------------------------------------------------------------------
  if (roleSlug === "receptionist") {
    document.getElementById("overview-subtitle").textContent = "Front Desk Registration, OPD Vitals Dispatch & Live Token Calling";
    const availBeds = db.beds.filter((b) => b.status === "available");
    const ac = db.activeCall;

    renderKpis([
      { label: "Now Calling Token", value: ac?.token || "—", sub: ac ? `${ac.patientName} → ${ac.room}` : "Waiting Screen", subClass: "text-success", iconName: "opd" },
      { label: "OPD Pipeline", value: db.opdQueue.length, sub: `${db.opdQueue.filter((q) => ["Checked In", "Waiting for Vitals"].includes(q.status)).length} waiting vitals`, iconName: "clock" },
      { label: "Registered Patients", value: db.patients.length, sub: "Master MRN index", iconName: "patients" },
      { label: "Available Beds", value: availBeds.length, sub: "Across 3 floors", iconName: "ipd" },
    ]);

    chart1Title.textContent = "Patient Registrations & OPD Flow";
    chart2Title.textContent = "Available Beds by Floor";
    chart3Wrap.classList.add("hidden");
    chartsGrid.className = "grid";

    createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
      type: "line",
      data: { labels: series.labels, datasets: [{ label: "OPD Visits", data: series.visits, borderColor: "#0d7377", fill: true, backgroundColor: "rgba(13,115,119,0.14)", tension: 0.35 }] },
      options: { responsive: true, maintainAspectRatio: false },
    });

    const floors = ["Floor 1", "Floor 2", "Floor 3"];
    createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
      type: "bar",
      data: { labels: floors, datasets: [{ label: "Available Beds", data: floors.map((f) => availBeds.filter((b) => b.floor === f).length), backgroundColor: "#15803d", borderRadius: 6 }] },
      options: { responsive: true, maintainAspectRatio: false },
    });

    renderRoleTabs([
      {
        id: "rec-opd",
        label: "OPD Token Desk",
        badge: db.opdQueue.length,
        render: () => tableHTML(
          ["Token", "Patient (MRN)", "Doctor", "Fee", "Status", "Action"],
          db.opdQueue.map((q) => `<tr><td class="text-mono fw-600">${escapeHTML(q.token)}</td><td>${escapeHTML(q.patientName)} (${escapeHTML(q.mrn)})</td><td>${escapeHTML(q.doctor)}</td><td>${escapeHTML(formatPKR(q.fee))}</td><td><span class="badge badge-info">${escapeHTML(q.status)}</span></td><td><a href="/pages/opd/queue.html" class="btn btn-secondary btn-sm">Manage</a></td></tr>`)
        ),
      },
      {
        id: "rec-pat",
        label: "Recent Registrations",
        badge: db.patients.length,
        render: () => tableHTML(
          ["MRN", "Name", "CNIC", "Phone", "Panel"],
          db.patients.map((p) => `<tr><td class="text-mono fw-600">${escapeHTML(p.mrn)}</td><td>${escapeHTML(p.name)}</td><td class="text-mono">${escapeHTML(p.cnic)}</td><td>${escapeHTML(p.phone)}</td><td><span class="badge badge-info">${escapeHTML(p.panel)}</span></td></tr>`)
        ),
      },
    ], tabState);
    return;
  }

  // -----------------------------------------------------------------------
  // 9. SUPER ADMIN / ADMIN MANAGER (Executive Full Hospital Overview)
  // -----------------------------------------------------------------------
  document.getElementById("overview-subtitle").textContent = "Executive 3-Floor Hospital Analytics, Finance & RBAC Governance";
  const totalRevenue = periodInvoices.reduce((s, i) => s + Number(i.paid || 0), 0);
  const occupiedBeds = db.beds.filter((b) => b.status === "occupied").length;
  const pct = db.beds.length ? Math.round((occupiedBeds / db.beds.length) * 100) : 0;

  renderKpis([
    { label: "Revenue (Period)", value: formatPKR(totalRevenue), smallValue: true, sub: `${periodInvoices.length} invoice(s)`, subClass: "text-success", iconName: "billing" },
    { label: "OPD & Patients", value: db.patients.length, sub: `${db.opdQueue.filter((q) => q.status !== "Completed").length} active in OPD`, iconName: "patients" },
    { label: "Bed Occupancy", value: `${pct}%`, sub: `${occupiedBeds}/${db.beds.length} beds occupied`, iconName: "ipd" },
    { label: "Staff On Duty", value: db.attendanceLogs.length, sub: `${db.staff.length} total staff`, iconName: "attendance" },
  ]);

  chart1Title.textContent = "Revenue (PKR) & Patient Visits Trend";
  chart2Title.textContent = "Department Revenue & 3-Floor Bed Status";

  createOrUpdateChart(chartInstances, "c1", "overview-chart-1", {
    type: "line",
    data: {
      labels: series.labels,
      datasets: [
        { label: "Revenue (PKR)", data: series.revenue, borderColor: "#0d7377", backgroundColor: "rgba(13,115,119,0.14)", fill: true, tension: 0.35, yAxisID: "y" },
        { label: "Patient Visits", data: series.visits, borderColor: "#0f2942", borderDash: [4, 4], tension: 0.3, yAxisID: "y1" },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { position: "left", ticks: { callback: (v) => `PKR ${Number(v).toLocaleString()}` } },
        y1: { position: "right", grid: { drawOnChartArea: false } },
      },
    },
  });

  const deptTotals = { OPD: 0, IPD: 0, Lab: 0, Radiology: 0, Pharmacy: 0 };
  periodInvoices.forEach((inv) => { deptTotals[inv.department] = (deptTotals[inv.department] || 0) + Number(inv.paid || 0); });
  createOrUpdateChart(chartInstances, "c2", "overview-chart-2", {
    type: "bar",
    data: { labels: Object.keys(deptTotals), datasets: [{ label: "PKR", data: Object.values(deptTotals), backgroundColor: ["#0d7377", "#0f2942", "#14919b", "#0369a1", "#15803d"], borderRadius: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, title: { display: true, text: "Department Revenue (PKR)" } } },
  });

  createOrUpdateChart(chartInstances, "c3", "overview-chart-3", {
    type: "doughnut",
    data: {
      labels: ["Available", "Occupied", "Cleaning", "Reserved", "Maint"],
      datasets: [{
        data: [
          db.beds.filter((b) => b.status === "available").length,
          occupiedBeds,
          db.beds.filter((b) => b.status === "cleaning").length,
          db.beds.filter((b) => b.status === "reserved").length,
          db.beds.filter((b) => b.status === "maintenance").length,
        ],
        backgroundColor: ["#15803d", "#b91c1c", "#b45309", "#0369a1", "#64748b"],
      }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display: true, text: "3-Floor Bed Status" }, legend: { position: "bottom" } } },
  });

  const adminTabs = [
    {
      id: "exec-ops",
      label: "Live Hospital Operations",
      badge: db.opdQueue.length + occupiedBeds,
      render: () => tableHTML(
        ["Invoice No", "Patient (MRN)", "Department", "Total (PKR)", "Paid (PKR)", "Status"],
        periodInvoices.map((i) => `<tr><td class="text-mono">${escapeHTML(i.invoiceNo)}</td><td>${escapeHTML(i.patientName)} (${escapeHTML(i.mrn)})</td><td><span class="badge badge-info">${escapeHTML(i.department)}</span></td><td>${escapeHTML(formatPKR(i.total))}</td><td>${escapeHTML(formatPKR(i.paid))}</td><td><span class="badge ${i.status === "Paid" ? "badge-success" : "badge-warning"}">${escapeHTML(i.status)}</span></td></tr>`)
      ),
    },
    {
      id: "exec-pharmacy",
      label: "Pharmacy POS & Stock",
      badge: db.pharmacySales.length,
      render: () => tableHTML(
        ["Receipt No", "Date", "Patient / Walk-in", "Medicines", "Total (PKR)", "Profit (PKR)"],
        db.pharmacySales.map((s) => `<tr><td class="text-mono">${escapeHTML(s.receiptNo || s.id)}</td><td>${escapeHTML(formatDateDDMMYYYY(s.date))}</td><td>${escapeHTML(s.patientName)}</td><td class="text-xs">${escapeHTML(s.medicine)}</td><td>${escapeHTML(formatPKR(s.total))}</td><td class="text-success fw-600">${escapeHTML(formatPKR(s.profit || 0))}</td></tr>`)
      ),
    },
    {
      id: "exec-staff-dir",
      label: "Staff Directory & Leaves",
      badge: db.staff.length,
      render: () => tableHTML(
        ["Staff ID", "Name & Designation", "Department / Shift", "Joining Date", "Salary (PKR)", "Leave Bal (A/C/S)", "Action"],
        db.staff.map((s) => `
          <tr>
            <td class="text-mono fw-600">${escapeHTML(s.staffId)}</td>
            <td><div class="fw-600">${escapeHTML(s.name)}</div><div class="text-xs text-muted">${escapeHTML(s.designation)}</div></td>
            <td class="text-xs">${escapeHTML(s.department)}<br>${escapeHTML(s.shift)}</td>
            <td>${escapeHTML(formatDateDDMMYYYY(s.joiningDate || "2024-01-01"))}</td>
            <td>${escapeHTML(formatPKR(s.salary))}</td>
            <td class="text-xs">A:${s.annualLeaves ?? 14} C:${s.casualLeaves ?? 8} S:${s.sickLeaves ?? 10}</td>
            <td><a href="/pages/admin/staff-directory.html?staff=${escapeHTML(s.id)}" class="btn btn-primary btn-sm">View Profile</a></td>
          </tr>`)
      ),
    },
  ];

  if (store.hasPermission("admin", "view")) {
    adminTabs.push({
      id: "exec-roles",
      label: "RBAC Roles Matrix",
      badge: 10,
      render: () => `<div id="exec-roles-dt"></div>`,
      onMount: () => {
        new DataTable("#exec-roles-dt", {
          pageSize: 10,
          columns: [
            { key: "name", label: "Role Name", sortable: true },
            { key: "slug", label: "Slug", sortable: true },
            { key: "user_count", label: "Users" },
            { key: "permissions_matrix", label: "Modules", render: (r) => `${Object.keys(r.permissions_matrix || {}).length} modules` },
          ],
          fetchData: (q) => api.get("/accounts/roles/", { params: q }),
        });
      },
    });
  }

  renderRoleTabs(adminTabs, tabState);
}

export function renderRoleOverview(user, periodState, tabState) {
  const roleSlug = user.effective_role?.slug || "super_admin";
  buildRoleDashboard(roleSlug, periodState, tabState);
}

