# Meesho Product Listing Automation - Seller Step-by-Step Guide

## 1. How the Meesho Product Listing Automation Works

Meesho's Supplier Panel (`supplier.meesho.com`) uses a single-page React application with dynamic validation rules for catalog uploads. Manual listing requires entering 15–30 attributes every time (GST %, HSN code, prices, package dimensions, return policies, fabric, manufacturer details).

**Meesho Auto-Lister Pro eliminates 95% of manual catalog entry:**

```mermaid
flowchart TD
    A["1. Seller logs into Meesho Supplier Panel"] --> B["2. Navigates to Catalogs > Add Single Catalog"]
    B --> C["3. Selects Product Category on Meesho"]
    C --> D{"First-time Setup or Existing Profile?"}
    D -- First-time --> E["Click 'Scan Current Page Form Fields' in Extension"]
    E --> F["Review/Tweak Values and Save as Category Profile"]
    D -- Existing --> G["Select Saved Category Profile"]
    G --> H["Click '⚡ 1-Click Auto Fill' (via Popup or On-Screen Widget)"]
    F --> H
    H --> I["Extension Dispatches React Synthetic Events & Selects Dropdowns"]
    I --> J["All Fields Populated with Visual Green Highlight"]
    J --> K["Seller uploads product image & submits catalog!"]
```

---

## 2. Step-by-Step Listing Workflow

### Step 1: Open Meesho Supplier Panel
1. Go to [https://supplier.meesho.com](https://supplier.meesho.com) and log in to your seller account.
2. In the left navigation, click on **Catalogs Uploads** > **Add Single Catalog**.
3. Select your product category and sub-category (e.g. *Men Fashion > Topwear > Shirts*).

### Step 2: Select Profile & 1-Click Auto Fill
1. Look at the bottom-right corner of your screen: the **Meesho Auto-Lister Floating Widget** is already active!
   *(Or click the Meesho Auto-Lister extension icon in Chrome's toolbar).*
2. Select your category profile (e.g. *Men Cotton Casual Shirts*).
3. Click the **"⚡ 1-Click Auto Fill"** button.
4. Watch as the extension instantly populates:
   - Product Title & Description
   - GST Percentage & HSN Code
   - Meesho Selling Price, MRP, and Defective Return Price
   - Available Inventory Quantity
   - Package Dimensions (Length, Width, Height in cm)
   - Package Weight (in Grams)
   - Country of Origin
   - Manufacturer & Packer Legal Details
   - Brand & Fabric attributes

### Step 3: Complete & Submit
1. Upload your product photos.
2. Review the pre-filled fields.
3. Click Meesho's **"Submit Catalog"** button. Listing done in under 15 seconds!

---

## 3. How to Create and Customize Category Profiles

### Method A: Scanning Directly from Meesho Form
1. Open any Meesho catalog upload page.
2. In the extension popup, click **"🔍 Scan Current Page Form Fields"**.
3. The extension reads all available inputs and opens the **Profile Editor** with detected values.
4. Give your profile a name (e.g. *Women Kurtis Rayon Daily*) and click **Save Profile**.

### Method B: Manual Profile Creation
1. Open the extension popup and click **"➕ New Profile"**.
2. Select the category (*Clothing, Electronics, Home & Kitchen, Beauty & Personal Care, Accessories, etc.*).
3. Fill in your preferred default pricing, dimensions, and legal details.
4. Click **Save Profile**.

---

## 4. Backup, Export & Import Profiles (JSON)
- **To Backup / Share**: Click **"📤 Export JSON"**. A `.json` file containing all your configurations will download immediately.
- **To Restore**: Click **"📥 Import JSON"**, select your backup `.json` file, and all profiles will be automatically restored to your account.
