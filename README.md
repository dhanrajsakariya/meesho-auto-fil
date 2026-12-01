# Meesho Auto-Lister Pro - Commercial Subscription Browser Extension

An exclusive, commercial-ready Chrome extension and backend SaaS platform designed specifically for the **Meesho Supplier Panel (`supplier.meesho.com`)** to automate product listing catalog entries, manage category-wise profiles, and support subscription-based monetization with 7-day free trials.

---

## 🌟 Key Highlights & Architecture

### 1. Subscription & Monetization System
- **Automatic 7-Day Free Trial**: Activated instantly on every new user registration with live expiration calculation.
- **Subscription Validation**: Rigorous backend validation before auto-filling catalogs; blocks expired users gracefully.
- **Admin Control Panel**:
  - View all registered users and filter by trial/subscription status.
  - Manually extend or modify individual user trial periods (+7, +14, +30 days or custom calendar dates).
  - Modify subscriptions (upgrade to Pro/Enterprise, update expiration dates).
  - Activate or deactivate user accounts.
  - Manage plans, pricing, and view payment/transaction history.

### 2. User Authentication
- Dedicated Login and Sign Up forms built into the extension popup and backend.
- Sign Up fields: Full Name, Email, Phone Number, Password.
- Bcrypt password hashing and JWT (JSON Web Token) session authentication.

### 3. Category-Wise Profiles & JSON Portability
- Organize listing configurations by product category:
  - **Clothing** (Shirts, Sarees, Kurtis, Jeans, etc.)
  - **Electronics** (Earbuds, Smartwatches, Cables, etc.)
  - **Home & Kitchen** (Cookware, Bottles, Decor, etc.)
  - **Beauty & Personal Care**, **Accessories**, etc.
- **Export to JSON**: Download complete profile configurations as a portable `.json` backup file.
- **Import from JSON**: 1-click restore or share profiles between seller accounts.
- Full CRUD: Create, Edit, Duplicate, and Delete profiles.

### 4. Automatic Meesho Product Listing Engine
- **Exclusively built for Meesho**: Operates on `supplier.meesho.com`.
- **Dynamic Field Recognition**: Identifies input types including text, numbers, standard `<select>` tags, React searchable comboboxes, radio buttons, and checkboxes.
- **React Synthetic Event Dispatcher**: Overcomes React 18+ value tracking (`Object.getOwnPropertyDescriptor(prototype, 'value').set`) to trigger genuine state changes without clearing inputs.
- **Visual Feedback**: Real-time green highlight on fields as they are filled.
- **Dual Interface**:
  - **Extension Popup**: Full profile manager, scan page button, 1-Click Run.
  - **In-Page Floating Widget**: Injected directly onto Meesho's screen for effortless multi-catalog workflows.

---

## 🚀 Quick Start Guide

### 1. Start the Backend API & Admin Dashboard
Open PowerShell:
```powershell
cd d:\laragon\www\meesho-auto-fil\backend
& "D:\laragon\bin\nodejs\node-v22\node.exe" server.js
```
The server will start on `http://localhost:5000`.

- **Admin Control Panel**: [http://localhost:5000/admin](http://localhost:5000/admin)
  - Default Email: `admin@meeshoautofill.com`
  - Default Password: `Admin@123456`
- **Demo Seller Login**:
  - Email: `seller@example.com`
  - Password: `Seller@123456` (Includes active 7-day trial and starter profiles)
- **Meesho Listing Test Simulator**: [http://localhost:5000/meesho-mock-listing.html](http://localhost:5000/meesho-mock-listing.html)

### 2. Load the Extension into Google Chrome
1. In Chrome, navigate to `chrome://extensions`.
2. Enable **Developer mode** (toggle in upper right).
3. Click **Load unpacked**.
4. Select the directory:
   ```
   d:\laragon\www\meesho-auto-fil\extension
   ```
5. The extension icon will appear in your Chrome toolbar.

---

## 📂 Project Directory Structure

```
meesho-auto-fil/
├── backend/
│   ├── config/
│   │   └── schema.sql                 # Complete database schema (SQLite / MySQL)
│   ├── controllers/
│   │   ├── authController.js          # Signup, Login, Password, 7-day trial
│   │   ├── profileController.js       # Category profiles CRUD, Import, Export
│   │   ├── subscriptionController.js  # Plan checkout, payment recording
│   │   ├── adminController.js         # Users, trial modification, stats
│   │   └── listingLogController.js    # Catalog automation audit logs
│   ├── middleware/
│   │   ├── auth.js                    # JWT verification
│   │   ├── adminAuth.js               # Admin RBAC check
│   │   └── subscriptionCheck.js       # Live trial & subscription validator
│   ├── models/
│   │   └── db.js                      # DB engine & helper queries
│   ├── public/
│   │   ├── index.html                 # Admin Dashboard UI
│   │   ├── css/dashboard.css
│   │   ├── js/dashboard.js
│   │   └── meesho-mock-listing.html   # Meesho Listing Simulator
│   ├── scripts/
│   │   ├── seed.js                    # Seed plans, admin & demo seller
│   │   ├── test-api.js                # API & Database test suite
│   │   └── test-automation.js         # Extension & DOM simulation test suite
│   ├── server.js                      # Express server entry point
│   ├── .env
│   └── package.json
├── extension/
│   ├── manifest.json                  # Manifest V3 (exclusive to Meesho)
│   ├── popup/
│   │   ├── popup.html                 # Extension popup UI
│   │   ├── popup.css                  # Modern styles
│   │   └── popup.js                   # Popup controller
│   ├── content/
│   │   ├── meesho-scanner.js          # DOM field scanner & mapper
│   │   ├── meesho-autofill.js         # React event dispatcher & automation
│   │   ├── floating-widget.js         # In-page floating action bar
│   │   └── widget-style.css           # Floating widget styles
│   ├── background/
│   │   └── service-worker.js          # Background token sync & runtime router
│   └── icons/
│       ├── icon16.png
│       ├── icon32.png
│       ├── icon48.png
│       └── icon128.png
├── docs/
│   ├── DATABASE_SCHEMA.md             # ER diagrams & table specifications
│   ├── API_DOCUMENTATION.md           # Endpoints, requests & responses
│   ├── MEESHO_LISTING_GUIDE.md        # Seller workflow on Meesho
│   └── SELLER_ACCOUNT_INTEGRATION.md  # Seller account verification guide
└── README.md
```

---

## 🧪 Running Automated Tests
Run the API and subscription test suite:
```powershell
cd d:\laragon\www\meesho-auto-fil\backend
& "D:\laragon\bin\nodejs\node-v22\node.exe" scripts/test-api.js
```

Run the extension & DOM automation verification suite:
```powershell
cd d:\laragon\www\meesho-auto-fil\backend
& "D:\laragon\bin\nodejs\node-v22\node.exe" scripts/test-automation.js
```
Both test suites execute with 100% pass rates.
