# Meesho Auto-Lister Pro - Database Architecture

## 1. Overview
The database architecture is designed for a scalable, commercial, subscription-based SaaS product. It supports user authentication, 7-day free trial tracking, payment history, admin controls, and category-wise dynamic listing profiles with JSON export/import.

It operates seamlessly on **SQLite (embedded zero-config)** for fast local development, and is 100% compatible with **MySQL 8.x** in production environments.

---

## 2. Entity-Relationship Model

```mermaid
erDiagram
    USERS ||--o{ CATEGORY_PROFILES : owns
    USERS ||--o{ PAYMENTS : makes
    USERS ||--o{ LISTING_LOGS : records
    PLANS ||--o{ USERS : assigns
    PLANS ||--o{ PAYMENTS : bills

    USERS {
        int id PK
        string full_name
        string email UK
        string phone
        string password_hash
        string role "user | admin"
        int is_active "1 | 0"
        datetime trial_start_at
        datetime trial_ends_at
        string subscription_status "trial | active | expired | cancelled"
        int current_plan_id FK
        datetime subscription_expires_at
        datetime created_at
        datetime updated_at
    }

    PLANS {
        int id PK
        string name
        string slug UK
        real price
        string currency
        int duration_days
        string description
        string features "JSON array"
        int is_active
        datetime created_at
    }

    PAYMENTS {
        int id PK
        int user_id FK
        int plan_id FK
        real amount
        string currency
        string payment_method
        string transaction_id
        string status
        string notes
        datetime created_at
    }

    CATEGORY_PROFILES {
        int id PK
        int user_id FK
        string profile_name
        string category_name
        string sub_category
        text form_data "JSON key-value"
        int is_default
        datetime created_at
        datetime updated_at
    }

    LISTING_LOGS {
        int id PK
        int user_id FK
        int profile_id FK
        string category_name
        int fields_filled_count
        string status
        text details "JSON logs"
        datetime created_at
    }
```

---

## 3. Table Definitions & Fields

### `users`
| Column | Type | Nullable | Description |
| :--- | :--- | :--- | :--- |
| `id` | INTEGER | No (PK, Auto) | Unique user ID |
| `full_name` | TEXT / VARCHAR(255) | No | Seller's full name |
| `email` | TEXT / VARCHAR(255) | No (Unique) | Login email address |
| `phone` | TEXT / VARCHAR(50) | No | Mobile / WhatsApp number |
| `password_hash` | TEXT / VARCHAR(255) | No | Bcrypt hashed password (salt rounds: 10) |
| `role` | TEXT / VARCHAR(20) | No (Def: 'user') | Role-based access control (`user`, `admin`) |
| `is_active` | INTEGER | No (Def: 1) | Account status (1 = Active, 0 = Deactivated by Admin) |
| `trial_start_at` | TEXT / DATETIME | No | ISO timestamp when 7-day free trial began |
| `trial_ends_at` | TEXT / DATETIME | No | ISO timestamp when 7-day free trial concludes |
| `subscription_status` | TEXT / VARCHAR(20) | No (Def: 'trial') | `trial`, `active`, `expired`, `cancelled` |
| `current_plan_id` | INTEGER | Yes (FK) | Reference to `plans.id` |
| `subscription_expires_at` | TEXT / DATETIME | Yes | ISO timestamp when paid subscription ends |
| `created_at` | TEXT / DATETIME | No (Def: NOW) | Account registration timestamp |
| `updated_at` | TEXT / DATETIME | No (Def: NOW) | Last modification timestamp |

### `plans`
| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | INTEGER PK | Unique plan ID |
| `name` | TEXT | Display name (e.g., Free Trial, Pro Monthly, Pro Quarterly, Annual) |
| `slug` | TEXT UK | Code slug (`trial`, `pro_monthly`, `pro_quarterly`, `annual_enterprise`) |
| `price` | REAL | Price in INR (e.g. 0, 799, 1999, 5999) |
| `duration_days` | INTEGER | Validity period in days (7, 30, 90, 365) |
| `features` | TEXT | JSON array of feature bullets displayed on dashboard |

### `category_profiles`
Stores reusable product configurations per category so sellers never type the same data twice.
| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | INTEGER PK | Profile ID |
| `user_id` | INTEGER FK | Owner user ID |
| `profile_name` | TEXT | User-defined name (e.g. "Pure Cotton Casual Shirts") |
| `category_name` | TEXT | Primary category (`Clothing`, `Electronics`, `Home & Kitchen`, etc.) |
| `sub_category` | TEXT | Specific sub-category path (e.g. `Men / Topwear / Shirts`) |
| `form_data` | TEXT (JSON) | Key-value store of all listing fields |
| `is_default` | INTEGER | 1 if default for that category, 0 otherwise |

### `form_data` JSON Structure Example
```json
{
  "product_name": "Premium Slim Fit Pure Cotton Casual Shirt",
  "description": "Breathable full sleeve cotton casual shirt with spread collar.",
  "meesho_price": "449",
  "mrp": "1299",
  "wrong_defective_return_price": "419",
  "inventory": "100",
  "gst_percentage": "5",
  "hsn_code": "6205",
  "brand": "Generic",
  "fabric": "100% Pure Cotton",
  "weight_grams": "250",
  "package_length": "28",
  "package_width": "20",
  "package_height": "3",
  "country_of_origin": "India",
  "manufacturer_details": "Standard Apparel Mills, Tirupur, Tamil Nadu",
  "packer_details": "Standard Apparel Mills, Tirupur, Tamil Nadu"
}
```
