# Meesho Auto-Lister Pro - API Documentation

Base URL: `http://localhost:5000/api`

---

## 1. Authentication Endpoints

### `POST /auth/signup`
Creates a new seller account with an automatic 7-day free trial and seeds default category profiles.
- **Request Body**:
  ```json
  {
    "full_name": "Ramesh Patel",
    "email": "ramesh@example.com",
    "phone": "+919876543210",
    "password": "Password@123"
  }
  ```
- **Response `201 Created`**:
  ```json
  {
    "success": true,
    "message": "Account created successfully! Your 7-day free trial has been activated.",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6...",
    "user": { "id": 2, "fullName": "Ramesh Patel", "email": "ramesh@example.com", "role": "user" },
    "subscription": { "isValid": true, "status": "trial", "daysRemaining": 7, "isTrial": true }
  }
  ```

### `POST /auth/login`
- **Request Body**:
  ```json
  { "email": "ramesh@example.com", "password": "Password@123" }
  ```
- **Response `200 OK`**:
  Returns JWT session token and live subscription status.

### `GET /auth/me`
- **Headers**: `Authorization: Bearer <token>`
- Returns user details, remaining trial days, and assigned plan.

---

## 2. Category Profiles Management

### `GET /profiles`
Returns all category profiles owned by the logged-in user.
- **Query Params**: `?category=Clothing` (optional filter)
- **Headers**: `Authorization: Bearer <token>`

### `POST /profiles`
Create a new profile.
- **Request Body**:
  ```json
  {
    "profile_name": "Festive Silk Sarees",
    "category_name": "Clothing",
    "sub_category": "Women / Ethnic / Sarees",
    "form_data": {
      "product_name": "Banarasi Kanjivaram Soft Silk Saree",
      "meesho_price": "699",
      "mrp": "2499",
      "hsn_code": "5007",
      "gst_percentage": "5",
      "inventory": "150"
    }
  }
  ```

### `PUT /profiles/:id`
Updates an existing profile.

### `DELETE /profiles/:id`
Deletes a profile.

### `POST /profiles/:id/duplicate`
Creates a copy of an existing profile for fast variant creation.

### `GET /profiles/export/json`
Downloads all or selected user profiles as a structured JSON file.

### `POST /profiles/import/json`
Restores profiles from an imported JSON file.

---

## 3. Subscription & Payments

### `GET /subscription/status`
Checks real-time validity of the user's trial or subscription.

### `GET /subscription/plans`
Lists available plans (Trial, Pro Monthly, Pro Quarterly, Annual).

### `POST /subscription/pay`
Processes a subscription payment or upgrade.
- **Request Body**:
  ```json
  {
    "plan_id": 2,
    "payment_method": "UPI",
    "transaction_id": "UPI_REF_987654"
  }
  ```

---

## 4. Admin Management (Requires `role: 'admin'`)

### `GET /admin/stats`
Returns complete dashboard statistics (total users, trials active, paid users, expired users, gross revenue, total automation runs).

### `GET /admin/users`
Lists all users with search (`?search=`), status filter (`?status=trial`), and live subscription calculation.

### `POST /admin/users/:id/modify-trial`
Allows the administrator to manually add extra trial days or set a custom trial expiration date.
- **Request Body**:
  ```json
  { "additional_days": 14 }
  ```
  *or*
  ```json
  { "custom_trial_end_date": "2026-12-31T23:59:59Z" }
  ```

### `POST /admin/users/:id/modify-subscription`
Modify subscription plan, status, or expiration date.

### `POST /admin/users/:id/toggle-status`
Activate or deactivate a user account (`{ "is_active": 0 }` or `{ "is_active": 1 }`).
