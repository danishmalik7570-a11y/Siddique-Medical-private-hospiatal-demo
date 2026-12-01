/**
 * Shared HMS operational store for Siddique Medical Hospital (3 Floors).
 * Persists clinical, pharmacy POS, billing, HR, and form-builder records in localStorage
 * and broadcasts live OPD token calls across browser tabs via BroadcastChannel.
 */

const STORAGE_KEY = "smh_hms_workspace_v2";
const queueChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("smh_queue_sync") : null;

function isoDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function buildSeedData() {
  const today = isoDaysAgo(0);
  return {
    sequences: { mrn: 6, opd: 105, adm: 14, lab: 28, rad: 15, inv: 42, staff: 6, rx: 12, pos: 8 },
    activeCall: {
      token: "T-101",
      patientName: "Muhammad Tariq",
      mrn: "SMH-2026-000001",
      doctor: "Dr. Salman Qureshi (Medicine)",
      room: "OPD Room 01 (Floor 1)",
      calledAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
    patients: [
      { id: "p-1", mrn: "SMH-2026-000001", name: "Muhammad Tariq", guardian: "Abdul Sattar", gender: "Male", age: 46, cnic: "35202-4411223-1", phone: "0300-4123456", city: "Lahore", bloodGroup: "B+", allergies: "Penicillin", panel: "Self-Pay", createdAt: isoDaysAgo(0) },
      { id: "p-2", mrn: "SMH-2026-000002", name: "Ayesha Siddiqua", guardian: "Kamran Siddiqui", gender: "Female", age: 31, cnic: "35201-8899112-4", phone: "0321-7788990", city: "Lahore", bloodGroup: "O+", allergies: "None", panel: "State Life", createdAt: isoDaysAgo(1) },
      { id: "p-3", mrn: "SMH-2026-000003", name: "Zainab Bibi", guardian: "Muhammad Aslam", gender: "Female", age: 58, cnic: "35202-3311445-8", phone: "0333-4561234", city: "Kasur", bloodGroup: "A+", allergies: "Sulfa", panel: "Sehat Card", createdAt: isoDaysAgo(3) },
      { id: "p-4", mrn: "SMH-2026-000004", name: "Hamza Raza", guardian: "Raza Hussain", gender: "Male", age: 24, cnic: "35202-9911220-3", phone: "0345-6123987", city: "Sheikhupura", bloodGroup: "AB+", allergies: "None", panel: "Self-Pay", createdAt: isoDaysAgo(6) },
      { id: "p-5", mrn: "SMH-2026-000005", name: "Fatima Noor", guardian: "Noor Ahmed", gender: "Female", age: 29, cnic: "35201-7722334-2", phone: "0301-9988776", city: "Lahore", bloodGroup: "O-", allergies: "NSAIDs", panel: "Adamjee", createdAt: isoDaysAgo(18) },
      { id: "p-6", mrn: "SMH-2026-000006", name: "Bilal Mahmood", guardian: "Mahmood Khan", gender: "Male", age: 64, cnic: "35202-1122998-5", phone: "0312-4455667", city: "Lahore", bloodGroup: "B-", allergies: "None", panel: "Self-Pay", createdAt: isoDaysAgo(42) },
    ],
    opdQueue: [
      { id: "opd-1", token: "T-101", mrn: "SMH-2026-000001", patientName: "Muhammad Tariq", doctor: "Dr. Salman Qureshi (Medicine)", room: "OPD Room 01", department: "OPD Medicine", fee: 1500, status: "In Consultation", bp: "130/85", temp: "98.6 F", pulse: "78", spo2: "98%", weight: "74", complaint: "Headache & elevated BP", diagnosis: "Hypertension (I10)", rxText: "Tab Risek 40mg OD x 14 days", date: today },
      { id: "opd-2", token: "T-102", mrn: "SMH-2026-000002", patientName: "Ayesha Siddiqua", doctor: "Dr. Hina Farooq (Gynae)", room: "OPD Room 02", department: "Gynecology", fee: 2000, status: "Ready for Doctor", bp: "118/76", temp: "98.4 F", pulse: "82", spo2: "99%", weight: "61", complaint: "Antenatal follow-up", diagnosis: "", rxText: "", date: today },
      { id: "opd-3", token: "T-103", mrn: "SMH-2026-000005", patientName: "Fatima Noor", doctor: "Dr. Salman Qureshi (Medicine)", room: "OPD Room 01", department: "OPD Medicine", fee: 1500, status: "Waiting for Vitals", bp: "", temp: "", pulse: "", spo2: "", weight: "", complaint: "Fever & sore throat", diagnosis: "", rxText: "", date: today },
      { id: "opd-4", token: "T-104", mrn: "SMH-2026-000004", patientName: "Hamza Raza", doctor: "Dr. Salman Qureshi (Medicine)", room: "OPD Room 01", department: "OPD Medicine", fee: 1500, status: "Completed", bp: "120/80", temp: "100.2 F", pulse: "88", spo2: "98%", weight: "68", complaint: "Sore throat", diagnosis: "Acute Pharyngitis (J02.9)", rxText: "Tab Augmentin 625mg BD x 5 days, Tab Panadol 500mg TDS", date: today },
      { id: "opd-5", token: "T-105", mrn: "SMH-2026-000003", patientName: "Zainab Bibi", doctor: "Dr. Usman Ali (Pediatrics)", room: "OPD Room 03", department: "OPD", fee: 1200, status: "Checked In", bp: "", temp: "", pulse: "", spo2: "", weight: "", complaint: "General checkup", diagnosis: "", rxText: "", date: today },
    ],
    prescriptions: [
      {
        id: "rx-11",
        rxNo: "SMH-RX-2026-000011",
        mrn: "SMH-2026-000004",
        patientName: "Hamza Raza",
        doctor: "Dr. Salman Qureshi (Medicine)",
        date: today,
        status: "Pending",
        items: [
          { medId: "med-2", brand: "Augmentin 625mg", qty: 10, dose: "1 Tab BD x 5 days" },
          { medId: "med-1", brand: "Panadol 500mg", qty: 15, dose: "1 Tab TDS x 5 days" },
        ],
      },
    ],
    beds: [
      { id: "b-101", floor: "Floor 1", ward: "Emergency Bay", code: "ER-01", rate: 2500, status: "occupied", mrn: "SMH-2026-000004", patientName: "Hamza Raza", doctor: "Dr. Salman Qureshi", admittedOn: isoDaysAgo(0) },
      { id: "b-102", floor: "Floor 1", ward: "Emergency Bay", code: "ER-02", rate: 2500, status: "available", mrn: "", patientName: "", doctor: "", admittedOn: "" },
      { id: "b-103", floor: "Floor 1", ward: "Emergency Bay", code: "ER-03", rate: 2500, status: "cleaning", mrn: "", patientName: "", doctor: "", admittedOn: "" },
      { id: "b-201", floor: "Floor 2", ward: "Male General Ward", code: "GW-M01", rate: 3000, status: "occupied", mrn: "SMH-2026-000001", patientName: "Muhammad Tariq", doctor: "Dr. Salman Qureshi", admittedOn: isoDaysAgo(1) },
      { id: "b-202", floor: "Floor 2", ward: "Male General Ward", code: "GW-M02", rate: 3000, status: "available", mrn: "", patientName: "", doctor: "", admittedOn: "" },
      { id: "b-203", floor: "Floor 2", ward: "Female General Ward", code: "GW-F01", rate: 3000, status: "occupied", mrn: "SMH-2026-000003", patientName: "Zainab Bibi", doctor: "Dr. Hina Farooq", admittedOn: isoDaysAgo(2) },
      { id: "b-204", floor: "Floor 2", ward: "Female General Ward", code: "GW-F02", rate: 3000, status: "reserved", mrn: "", patientName: "", doctor: "", admittedOn: "" },
      { id: "b-301", floor: "Floor 3", ward: "Private Suites", code: "PVT-301", rate: 8500, status: "occupied", mrn: "SMH-2026-000002", patientName: "Ayesha Siddiqua", doctor: "Dr. Hina Farooq", admittedOn: isoDaysAgo(1) },
      { id: "b-302", floor: "Floor 3", ward: "Private Suites", code: "PVT-302", rate: 8500, status: "available", mrn: "", patientName: "", doctor: "", admittedOn: "" },
      { id: "b-303", floor: "Floor 3", ward: "ICU", code: "ICU-01", rate: 15000, status: "occupied", mrn: "SMH-2026-000006", patientName: "Bilal Mahmood", doctor: "Dr. Salman Qureshi", admittedOn: isoDaysAgo(3) },
      { id: "b-304", floor: "Floor 3", ward: "ICU", code: "ICU-02", rate: 15000, status: "available", mrn: "", patientName: "", doctor: "", admittedOn: "" },
      { id: "b-305", floor: "Floor 3", ward: "OT Recovery", code: "OT-01", rate: 12000, status: "maintenance", mrn: "", patientName: "", doctor: "", admittedOn: "" },
    ],
    wardNotes: [
      { id: "wn-1", bedCode: "ICU-01", mrn: "SMH-2026-000006", author: "Nurse Sadia", type: "Nursing Note", note: "Vitals stable; SpO2 97% on 2L O2, BP 135/82", date: today },
      { id: "wn-2", bedCode: "GW-M01", mrn: "SMH-2026-000001", author: "Dr. Salman Qureshi", type: "Doctor Round", note: "Continue IV Ceftriaxone 1g BD; review CBC tomorrow morning.", date: today },
    ],
    labOrders: [
      { id: "lab-1", labNo: "SMH-LAB-2026-000025", mrn: "SMH-2026-000001", patientName: "Muhammad Tariq", testName: "Complete Blood Count (CBC)", sampleType: "EDTA Blood", price: 1100, status: "Verified", resultSummary: "Hb 13.4 g/dL, WBC 8.2 x10^9/L, Platelets 240", critical: false, date: today },
      { id: "lab-2", labNo: "SMH-LAB-2026-000026", mrn: "SMH-2026-000003", patientName: "Zainab Bibi", testName: "Liver Function Test (LFT)", sampleType: "Serum", price: 1800, status: "Sample Collected", resultSummary: "", critical: false, date: today },
      { id: "lab-3", labNo: "SMH-LAB-2026-000027", mrn: "SMH-2026-000006", patientName: "Bilal Mahmood", testName: "Troponin-I Quantitative", sampleType: "Serum", price: 2800, status: "Result Entered", resultSummary: "0.42 ng/mL (Elevated)", critical: true, date: isoDaysAgo(1) },
    ],
    radiologyOrders: [
      { id: "rad-1", scanNo: "SMH-RAD-2026-000013", mrn: "SMH-2026-000002", patientName: "Ayesha Siddiqua", scanType: "Ultrasound Pelvis / Obstetric", price: 2500, status: "Signed Off", findings: "Single live intrauterine fetus, normal cardiac activity, adequate liquor.", date: today },
      { id: "rad-2", scanNo: "SMH-RAD-2026-000014", mrn: "SMH-2026-000001", patientName: "Muhammad Tariq", scanType: "Ultrasound Whole Abdomen", price: 2200, status: "Scheduled", findings: "", date: today },
    ],
    medicines: [
      { id: "med-1", sku: "MED-001", barcode: "896400100001", generic: "Paracetamol", brand: "Panadol 500mg", form: "Tablet", strength: "500mg", category: "Analgesic", stripsPerBox: 10, tabletsPerStrip: 10, batch: "B-2604", expiry: "2027-08-15", stock: 640, minStock: 100, costPrice: 5, unitPrice: 8, supplier: "GSK Pakistan" },
      { id: "med-2", sku: "MED-002", barcode: "896400100002", generic: "Amoxicillin + Clavulanate", brand: "Augmentin 625mg", form: "Tablet", strength: "625mg", category: "Antibiotic", stripsPerBox: 2, tabletsPerStrip: 6, batch: "B-2601", expiry: "2026-12-30", stock: 186, minStock: 60, costPrice: 36, unitPrice: 48, supplier: "GSK Pakistan" },
      { id: "med-3", sku: "MED-003", barcode: "896400100003", generic: "Ceftriaxone", brand: "Rocephin 1g IV", form: "Injection", strength: "1g", category: "Antibiotic", stripsPerBox: 10, tabletsPerStrip: 1, batch: "B-2609", expiry: "2027-04-20", stock: 42, minStock: 50, costPrice: 310, unitPrice: 420, supplier: "Roche Pharma" },
      { id: "med-4", sku: "MED-004", barcode: "896400100004", generic: "Omeprazole", brand: "Risek 40mg", form: "Capsule", strength: "40mg", category: "Gastro", stripsPerBox: 2, tabletsPerStrip: 7, batch: "B-2611", expiry: "2027-11-01", stock: 310, minStock: 80, costPrice: 24, unitPrice: 35, supplier: "Getz Pharma" },
      { id: "med-5", sku: "MED-005", barcode: "896400100005", generic: "Metformin", brand: "Glucophage 500mg", form: "Tablet", strength: "500mg", category: "Diabetes", stripsPerBox: 10, tabletsPerStrip: 10, batch: "B-2512", expiry: "2026-12-15", stock: 95, minStock: 100, costPrice: 9, unitPrice: 14, supplier: "Martin Dow" },
      { id: "med-6", sku: "MED-006", barcode: "896400100006", generic: "Azithromycin", brand: "Azomax 500mg", form: "Tablet", strength: "500mg", category: "Antibiotic", stripsPerBox: 1, tabletsPerStrip: 6, batch: "B-2614", expiry: "2027-09-10", stock: 162, minStock: 40, costPrice: 65, unitPrice: 92, supplier: "Sandoz" },
      { id: "med-7", sku: "MED-007", barcode: "896400100007", generic: "Normal Saline 0.9%", brand: "NS 1000ml Drip", form: "IV Fluid", strength: "1000ml", category: "IV Fluids", stripsPerBox: 10, tabletsPerStrip: 1, batch: "B-2620", expiry: "2028-01-20", stock: 220, minStock: 50, costPrice: 95, unitPrice: 145, supplier: "Otsuka Pakistan" },
      { id: "med-8", sku: "MED-008", barcode: "896400100008", generic: "Ibuprofen", brand: "Brufen 400mg", form: "Tablet", strength: "400mg", category: "Analgesic", stripsPerBox: 10, tabletsPerStrip: 10, batch: "B-2607", expiry: "2027-05-01", stock: 410, minStock: 100, costPrice: 7, unitPrice: 12, supplier: "Abbott" },
    ],
    pharmacySales: [
      {
        id: "ps-1",
        receiptNo: "SMH-POS-2026-000007",
        mrn: "SMH-2026-000001",
        patientName: "Muhammad Tariq",
        medicine: "Augmentin 625mg (x14)",
        items: [{ brand: "Augmentin 625mg", batch: "B-2601", qty: 14, unitPrice: 48, costPrice: 36, lineTotal: 672 }],
        subtotal: 672,
        discount: 0,
        total: 672,
        profit: 168,
        method: "Cash",
        cashier: "Tariq Mehmood",
        date: today,
      },
      {
        id: "ps-2",
        receiptNo: "SMH-POS-2026-000006",
        mrn: "SMH-2026-000004",
        patientName: "Hamza Raza",
        medicine: "Panadol 500mg (x20)",
        items: [{ brand: "Panadol 500mg", batch: "B-2604", qty: 20, unitPrice: 8, costPrice: 5, lineTotal: 160 }],
        subtotal: 160,
        discount: 0,
        total: 160,
        profit: 60,
        method: "Cash",
        cashier: "Tariq Mehmood",
        date: isoDaysAgo(1),
      },
    ],
    grnLogs: [
      { id: "grn-1", date: isoDaysAgo(2), supplier: "GSK Pakistan", brand: "Augmentin 625mg", batch: "B-2601", qty: 200, costTotal: 7200 },
    ],
    invoices: [
      { id: "inv-1", invoiceNo: "SMH-INV-2026-000038", mrn: "SMH-2026-000001", patientName: "Muhammad Tariq", department: "OPD", description: "OPD Consultation + CBC + Medicines", total: 3272, paid: 3272, discount: 0, status: "Paid", method: "Cash", date: isoDaysAgo(0) },
      { id: "inv-2", invoiceNo: "SMH-INV-2026-000039", mrn: "SMH-2026-000002", patientName: "Ayesha Siddiqua", department: "Radiology", description: "Ultrasound Obstetric + Private Room Deposit", total: 19500, paid: 10000, discount: 0, status: "Partial", method: "Bank Transfer", date: isoDaysAgo(0) },
      { id: "inv-3", invoiceNo: "SMH-INV-2026-000040", mrn: "SMH-2026-000003", patientName: "Zainab Bibi", department: "IPD", description: "Female Ward 2 Days + LFT", total: 7800, paid: 5000, discount: 300, status: "Partial", method: "Cash", date: isoDaysAgo(2) },
      { id: "inv-4", invoiceNo: "SMH-INV-2026-000041", mrn: "SMH-2026-000004", patientName: "Hamza Raza", department: "Pharmacy", description: "ER Fee + Medications", total: 4200, paid: 4200, discount: 0, status: "Paid", method: "Card", date: isoDaysAgo(5) },
      { id: "inv-5", invoiceNo: "SMH-INV-2026-000034", mrn: "SMH-2026-000005", patientName: "Fatima Noor", department: "Lab", description: "Full Panel Biochemistry", total: 6400, paid: 6400, discount: 0, status: "Paid", method: "Cash", date: isoDaysAgo(14) },
      { id: "inv-6", invoiceNo: "SMH-INV-2026-000021", mrn: "SMH-2026-000006", patientName: "Bilal Mahmood", department: "IPD", description: "ICU 3 Days + Troponin-I", total: 47800, paid: 40000, discount: 0, status: "Partial", method: "Cash", date: isoDaysAgo(40) },
    ],
    staff: [
      { id: "st-1", staffId: "SMH-STF-2026-0001", name: "Dr. Salman Qureshi", designation: "Consultant Physician", department: "Medicine", shift: "Morning (08:00-16:00)", joiningDate: "2023-03-15", phone: "0300-8411223", emergencyContact: "0300-8411200 (Wife)", cnic: "35202-1100223-1", bloodGroup: "B+", salary: 260000, annualLeaves: 14, casualLeaves: 8, sickLeaves: 10, status: "Active", qrToken: "SMH-QR-91A4F2C8" },
      { id: "st-2", staffId: "SMH-STF-2026-0002", name: "Dr. Hina Farooq", designation: "Consultant Gynecologist", department: "Gynecology", shift: "Morning (09:00-17:00)", joiningDate: "2024-01-10", phone: "0321-9411224", emergencyContact: "0321-9411001 (Brother)", cnic: "35201-2200334-2", bloodGroup: "A+", salary: 280000, annualLeaves: 12, casualLeaves: 9, sickLeaves: 10, status: "Active", qrToken: "SMH-QR-77D2E10B" },
      { id: "st-3", staffId: "SMH-STF-2026-0003", name: "Sadia Parveen", designation: "Head Staff Nurse", department: "ICU / Wards", shift: "Night (20:00-08:00)", joiningDate: "2022-07-01", phone: "0333-5544332", emergencyContact: "0333-5544111 (Husband)", cnic: "35202-5566778-4", bloodGroup: "O+", salary: 75000, annualLeaves: 10, casualLeaves: 6, sickLeaves: 8, status: "Active", qrToken: "SMH-QR-49C8B11E" },
      { id: "st-4", staffId: "SMH-STF-2026-0004", name: "Kamran Akram", designation: "Senior Lab Technologist", department: "Laboratory", shift: "Morning (08:00-16:00)", joiningDate: "2023-11-20", phone: "0302-6677889", emergencyContact: "0302-6677000 (Father)", cnic: "35202-6677889-5", bloodGroup: "AB+", salary: 68000, annualLeaves: 14, casualLeaves: 7, sickLeaves: 10, status: "Active", qrToken: "SMH-QR-31F9A64D" },
      { id: "st-5", staffId: "SMH-STF-2026-0005", name: "Tariq Mehmood", designation: "Chief Pharmacist", department: "Pharmacy", shift: "Evening (14:00-22:00)", joiningDate: "2024-05-05", phone: "0345-1234567", emergencyContact: "0345-1234000 (Brother)", cnic: "35201-9988771-7", bloodGroup: "B-", salary: 95000, annualLeaves: 13, casualLeaves: 8, sickLeaves: 9, status: "Active", qrToken: "SMH-QR-62E3D89A" },
    ],
    leaveRequests: [
      { id: "lv-1", staffId: "SMH-STF-2026-0003", staffName: "Sadia Parveen", department: "ICU / Wards", leaveType: "Casual Leave", fromDate: isoDaysAgo(-2), toDate: isoDaysAgo(-3), days: 2, reason: "Family wedding in Gujranwala", status: "Pending" },
      { id: "lv-2", staffId: "SMH-STF-2026-0004", staffName: "Kamran Akram", department: "Laboratory", leaveType: "Annual Leave", fromDate: isoDaysAgo(-5), toDate: isoDaysAgo(-7), days: 3, reason: "Personal travel", status: "Pending" },
      { id: "lv-3", staffId: "SMH-STF-2026-0002", staffName: "Dr. Hina Farooq", department: "Gynecology", leaveType: "Sick Leave", fromDate: isoDaysAgo(4), toDate: isoDaysAgo(4), days: 1, reason: "Migraine rest", status: "Approved" },
    ],
    attendanceLogs: [
      { id: "att-1", staffId: "SMH-STF-2026-0001", name: "Dr. Salman Qureshi", department: "Medicine", type: "IN", time: "08:04", status: "On Time", date: today },
      { id: "att-2", staffId: "SMH-STF-2026-0002", name: "Dr. Hina Farooq", department: "Gynecology", type: "IN", time: "09:18", status: "Late (18m)", date: today },
      { id: "att-3", staffId: "SMH-STF-2026-0004", name: "Kamran Akram", department: "Laboratory", type: "IN", time: "07:56", status: "On Time", date: today },
    ],
    formTemplates: [
      {
        id: "ft-adm",
        name: "Admission Form",
        module: "IPD",
        version: 1,
        paper: "A4",
        fields: [
          { id: "f1", type: "section", label: "Patient & Admission Details", required: false },
          { id: "f2", type: "autofill", label: "Patient Name & MRN", required: true },
          { id: "f3", type: "text", label: "Admitting Diagnosis", required: true },
          { id: "f4", type: "dropdown", label: "Admission Type (Planned / Emergency)", required: true },
          { id: "f5", type: "signature", label: "Attendant Consent Signature", required: true },
        ],
      },
      {
        id: "ft-dis",
        name: "Discharge Summary",
        module: "IPD",
        version: 1,
        paper: "A4",
        fields: [
          { id: "f1", type: "section", label: "Hospital Course & Discharge Plan", required: false },
          { id: "f2", type: "autofill", label: "Patient MRN & Ward/Bed", required: true },
          { id: "f3", type: "textarea", label: "Clinical Summary & Procedures", required: true },
          { id: "f4", type: "table", label: "Discharge Medications (Medicine / Dose / Days)", required: true },
          { id: "f5", type: "date", label: "Follow-up Date", required: true },
          { id: "f6", type: "signature", label: "Consultant Sign-off", required: true },
        ],
      },
      {
        id: "ft-usg",
        name: "Ultrasound Report",
        module: "Radiology",
        version: 1,
        paper: "A4",
        fields: [
          { id: "f1", type: "autofill", label: "Patient Name / Age / Gender", required: true },
          { id: "f2", type: "text", label: "Study / Examination", required: true },
          { id: "f3", type: "textarea", label: "Sonographic Findings", required: true },
          { id: "f4", type: "textarea", label: "Impression", required: true },
          { id: "f5", type: "signature", label: "Radiologist / Sonographer", required: true },
        ],
      },
      {
        id: "ft-rec",
        name: "Thermal Receipt (80mm)",
        module: "Billing",
        version: 1,
        paper: "80mm",
        fields: [
          { id: "f1", type: "autofill", label: "Invoice No & MRN", required: true },
          { id: "f2", type: "table", label: "Line Items (Service / Qty / PKR)", required: true },
          { id: "f3", type: "number", label: "Amount Paid (PKR)", required: true },
        ],
      },
    ],
  };
}

export const hmsData = {
  getAll() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    try {
      return JSON.parse(raw);
    } catch {
      const seed = buildSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
  },

  saveAll(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    if (queueChannel) {
      queueChannel.postMessage({ type: "sync", activeCall: data.activeCall || null });
    }
    return data;
  },

  subscribeSync(callback) {
    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) callback(this.getAll());
    });
    if (queueChannel) {
      queueChannel.addEventListener("message", () => callback(this.getAll()));
    }
  },

  resetSeed() {
    const seed = buildSeedData();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  },

  nextNumber(key, prefix, pad = 6) {
    const db = this.getAll();
    db.sequences[key] = (db.sequences[key] || 0) + 1;
    this.saveAll(db);
    return `SMH-${prefix}-2026-${String(db.sequences[key]).padStart(pad, "0")}`;
  },
};
