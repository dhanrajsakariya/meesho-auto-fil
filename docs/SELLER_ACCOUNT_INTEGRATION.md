# Meesho Seller Account & Listing Verification Guide

## 1. Current Development & Testing Status
The complete architecture, database, backend API, admin control panel, Chrome extension (Manifest V3), and DOM automation engine have been built and tested with a built-in **Meesho Listing Page Simulator** (`http://localhost:5000/meesho-mock-listing.html`).

---

## 2. When to Provide Seller Account Access & Resources

To run live verifications on your actual Meesho seller dashboard and verify specific category sub-forms, the following resources are helpful:

### Recommended Resources from You:
1. **Live Test on Your End**:
   - You can load the extension directly into your Chrome browser (steps below) and test on your live Meesho seller account immediately!
2. **Category-Specific Screenshots or Form Dumps**:
   - If you sell in specialized categories (e.g., fine jewelry, footwear with foot-length charts, or electronics with IMEI attributes), taking a screenshot of that specific catalog page or inspecting the field labels helps ensure 100% attribute coverage.
3. **Seller Account Access (Optional)**:
   - If you prefer us to test live uploads directly or verify edge-case dropdowns on specific categories on Meesho's production panel, you can share temporary seller credentials or a sub-user login with "Cataloging Only" permissions.

---

## 3. How to Load the Extension in Google Chrome (Developer Mode)

1. Open **Google Chrome**.
2. In the address bar, type:
   ```
   chrome://extensions
   ```
   and press **Enter**.
3. In the top-right corner, toggle **Developer mode** to **ON**.
4. Click the **"Load unpacked"** button in the top-left corner.
5. In the file picker, navigate to:
   ```
   D:\laragon\www\meesho-auto-fil\extension
   ```
   and click **Select Folder**.
6. **Meesho Auto-Lister Pro** is now installed in your browser! Pin the extension to your Chrome toolbar for easy access.

---

## 4. Starting the Backend API & Admin Dashboard

1. Open your terminal or PowerShell.
2. Navigate to the backend directory:
   ```powershell
   cd d:\laragon\www\meesho-auto-fil\backend
   ```
3. Start the server:
   ```powershell
   & "D:\laragon\bin\nodejs\node-v22\node.exe" server.js
   ```
4. Access:
   - **Admin Control Panel**: [http://localhost:5000/admin](http://localhost:5000/admin)
     - Email: `admin@meeshoautofill.com`
     - Password: `Admin@123456`
   - **Meesho Listing Test Simulator**: [http://localhost:5000/meesho-mock-listing.html](http://localhost:5000/meesho-mock-listing.html)
   - **Live Meesho Supplier Panel**: [https://supplier.meesho.com](https://supplier.meesho.com)
