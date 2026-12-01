"""
RBAC constants: HMS modules, permission actions, and default role definitions.
"""

MODULES = [
    ("hospital", "Hospital Setup"),
    ("patients", "Patients"),
    ("opd", "OPD & Queue"),
    ("ipd", "IPD, Wards & Beds"),
    ("laboratory", "Laboratory"),
    ("radiology", "Ultrasound / Radiology"),
    ("pharmacy", "Pharmacy"),
    ("billing", "Billing & Accounts"),
    ("hr", "HR & Payroll"),
    ("attendance", "QR Attendance"),
    ("idcards", "Staff ID Cards"),
    ("formbuilder", "Form & Print Builder"),
    ("reports", "Reports & Analytics"),
    ("admin", "Super Admin & Settings"),
]

MODULE_CODES = [code for code, _ in MODULES]

ACTIONS = [
    ("view", "View"),
    ("create", "Create"),
    ("edit", "Edit"),
    ("delete", "Delete"),
    ("print", "Print"),
    ("approve", "Approve"),
    ("export", "Export"),
]

ACTION_CODES = [code for code, _ in ACTIONS]

ALL_ACTIONS = tuple(ACTION_CODES)

# Default 10 hospital roles and their baseline module permissions
DEFAULT_ROLES = [
    {
        "name": "Super Admin",
        "slug": "super_admin",
        "description": "Full unrestricted control over Siddique Medical Hospital HMS.",
        "is_system": True,
        "is_super_admin": True,
        "permissions": {m: list(ALL_ACTIONS) for m in MODULE_CODES},
    },
    {
        "name": "Admin/Manager",
        "slug": "admin_manager",
        "description": "Hospital operations manager with oversight across clinical and administrative modules.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "hospital": ["view", "create", "edit", "export"],
            "patients": ["view", "create", "edit", "print", "export"],
            "opd": ["view", "create", "edit", "print", "export"],
            "ipd": ["view", "create", "edit", "print", "approve", "export"],
            "laboratory": ["view", "print", "export"],
            "radiology": ["view", "print", "export"],
            "pharmacy": ["view", "approve", "export"],
            "billing": ["view", "approve", "print", "export"],
            "hr": ["view", "create", "edit", "approve", "export"],
            "attendance": ["view", "edit", "approve", "export"],
            "idcards": ["view", "create", "print"],
            "formbuilder": ["view", "create", "edit", "print"],
            "reports": ["view", "print", "export"],
            "admin": ["view"],
        },
    },
    {
        "name": "Receptionist",
        "slug": "receptionist",
        "description": "Front desk patient registration, OPD appointments/tokens, vitals intake, and billing reception.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "hospital": ["view"],
            "patients": ["view", "create", "edit", "delete", "print"],
            "opd": ["view", "create", "edit", "delete", "print"],
            "ipd": ["view", "create", "print"],
            "laboratory": ["view", "create", "print"],
            "radiology": ["view", "create", "print"],
            "billing": ["view", "create", "print"],
        },
    },
    {
        "name": "Doctor",
        "slug": "doctor",
        "description": "OPD consultations, prescriptions, IPD rounds, and clinical orders.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "hospital": ["view"],
            "patients": ["view", "edit", "print"],
            "opd": ["view", "create", "edit", "print", "approve"],
            "ipd": ["view", "create", "edit", "print", "approve"],
            "laboratory": ["view", "create", "print"],
            "radiology": ["view", "create", "print"],
            "pharmacy": ["view"],
            "reports": ["view"],
        },
    },
    {
        "name": "Nurse",
        "slug": "nurse",
        "description": "Ward care, vitals, nursing notes, medication charts, and bed management.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "hospital": ["view"],
            "patients": ["view"],
            "opd": ["view", "edit"],
            "ipd": ["view", "create", "edit", "print"],
            "laboratory": ["view", "print"],
            "radiology": ["view"],
        },
    },
    {
        "name": "Lab Technician",
        "slug": "lab_technician",
        "description": "Sample collection, laboratory result entry, verification, and report printing.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "patients": ["view"],
            "laboratory": ["view", "create", "edit", "print", "approve", "export"],
        },
    },
    {
        "name": "Radiologist/Sonographer",
        "slug": "radiologist_sonographer",
        "description": "Ultrasound and radiology scan reporting, sign-off, and printing.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "patients": ["view"],
            "radiology": ["view", "create", "edit", "print", "approve", "export"],
        },
    },
    {
        "name": "Pharmacist",
        "slug": "pharmacist",
        "description": "Medicine stock, purchases, dispensing, returns, and expiry management.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "pharmacy": ["view", "create", "edit", "print", "approve", "export"],
            "reports": ["view", "export"],
        },
    },
    {
        "name": "Cashier/Accountant",
        "slug": "cashier_accountant",
        "description": "Invoices, payments, deposits, refunds, cash closing, and financial reports.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "patients": ["view"],
            "opd": ["view"],
            "ipd": ["view"],
            "billing": ["view", "create", "edit", "print", "approve", "export"],
            "reports": ["view", "print", "export"],
        },
    },
    {
        "name": "HR Officer",
        "slug": "hr_officer",
        "description": "Staff profiles, shifts, rosters, QR attendance, ID cards, and payroll.",
        "is_system": True,
        "is_super_admin": False,
        "permissions": {
            "hospital": ["view"],
            "hr": ["view", "create", "edit", "print", "approve", "export"],
            "attendance": ["view", "create", "edit", "approve", "export"],
            "idcards": ["view", "create", "edit", "print", "approve"],
            "reports": ["view", "export"],
        },
    },
]

