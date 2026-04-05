# 🏠 Rent-Sure — AI-Powered Rental Protection Platform

**Rent-Sure** replaces traditional upfront security deposits with an affordable monthly protection plan. Tenants pay small monthly premiums; landlords get full AI-validated coverage.

---

## 📸 Key Features

| Feature | Description |
|---|---|
| 🔐 **JWT Authentication** | Role-based login (Tenant / Landlord / Admin) |
| 📋 **KYC Verification** | Identity submission and admin review workflow |
| 🤖 **AI Risk Scoring** | ML-powered tenant risk assessment (Random Forest) |
| 📄 **Policy Management** | Algorithmic premium calculation based on deposit + risk |
| 💳 **Payments** | Simulated monthly premium payment tracking |
| 🖼️ **AI Claim Validation** | Image upload → CNN analysis → damage severity + fraud risk |
| 🎨 **Premium UI** | Warm earth-tone design (beige/brown) with smooth animations |

---

## 🏗️ Architecture

```
┌─────────────────────┐     ┌──────────────────────┐     ┌─────────────────────┐
│   React + Vite      │────▶│   Node.js + Express  │────▶│     PostgreSQL       │
│   Port: 5173        │◀────│   Port: 5000          │     │   (local / Neon)     │
└─────────────────────┘     └──────────┬───────────┘     └─────────────────────┘
                                       │
                                       ▼
                            ┌──────────────────────┐
                            │  Python FastAPI       │
                            │  ML Service           │
                            │  Port: 8000           │
                            │  • Tenant Risk (RF)   │
                            │  • Claim Image (RF)   │
                            └──────────────────────┘
```

---

## ⚙️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite, Vanilla CSS (warm earth theme) |
| **Backend** | Node.js, Express 5, JWT, bcrypt, multer |
| **Database** | PostgreSQL (pg library, connection pooling) |
| **ML Service** | Python 3, FastAPI, scikit-learn, Pillow |
| **AI Models** | Random Forest (risk) + RF Classifier (damage) |

---

## 📦 Folder Structure

```
Rent-Sure/
├── frontend/               # React + Vite SPA
│   └── src/
│       ├── pages/          # LandingPage, TenantDashboard, LandlordDashboard, Login, Register
│       └── services/api.js # Axios client
│
├── backend/                # Express REST API
│   ├── controllers/        # Auth, KYC, Property, Risk, Policy, Payment, Claim
│   ├── models/             # DB query functions (pg)
│   ├── routes/             # Express routers
│   ├── middleware/         # auth (JWT), upload (multer)
│   ├── uploads/            # Claim evidence images (auto-created)
│   ├── alter_db.js         # Migration: invite_code for Properties
│   └── migrate_claims.js   # Migration: AI columns for Claims
│
└── ml-service/             # FastAPI ML Server
    ├── main.py             # /predict-risk + /analyze-claim endpoints
    ├── train.py            # Trains tenant risk model
    ├── train_claim_model.py# Trains damage image classifier
    └── model/
          ├── model.pkl           # Risk scoring model
          └── claim_classifier.pkl# Damage detection model
```

---

## 🚀 Setup & Run

### Prerequisites
- Node.js 18+
- Python 3.9+ with pip
- PostgreSQL (local or Neon cloud)
- Git

### 1. Clone & Install

```bash
git clone <repo-url>
cd Rent-Sure

# Backend dependencies
cd backend && npm install && cd ..

# Frontend dependencies
cd frontend && npm install && cd ..

# ML service virtual environment
cd ml-service
python -m venv venv

# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
cd ..
```

### 2. Configure Environment

Create `backend/.env`:
```env
PORT=5000
DATABASE_URL=postgresql://username:password@localhost:5432/rentsure
JWT_SECRET=your_super_secret_key_here
```

### 3. Database Setup

```sql
-- Run in psql or pgAdmin:
CREATE DATABASE rentsure;
```

Then apply the schema:
```bash
# macOS/Linux:
psql -U postgres -d rentsure -f database/schema.sql

# Or connect in pgAdmin and run database/schema.sql
```

Then run migrations:
```bash
cd backend
node alter_db.js           # Adds invite_code to Properties
node migrate_claims.js     # Adds AI columns to Claims
```

### 4. Train the ML Models (one-time)

```bash
cd ml-service
venv\Scripts\activate       # Windows
# source venv/bin/activate  # macOS/Linux

python train.py             # Trains tenant risk model → model/model.pkl
python train_claim_model.py # Trains damage classifier → model/claim_classifier.pkl
```

### 5. Start Everything

**Option A — Automated (Windows PowerShell):**
```powershell
cd Rent-Sure
.\start_all.ps1
```
This opens 3 separate terminal windows automatically.

**Option B — Manual (3 terminals):**

```bash
# Terminal 1 — ML Service
cd ml-service
venv\Scripts\activate
python -m uvicorn main:app --port 8000 --reload

# Terminal 2 — Backend
cd backend
node index.js

# Terminal 3 — Frontend
cd frontend
npm run dev
```

**Open your browser:** http://localhost:5173

---

## 👤 User Roles & Workflows

### 🏠 Tenant
1. Register → Login
2. Submit KYC (PAN + ID document)
3. Run AI Risk Assessment (income, credit score, employment)
4. Get invite code from landlord
5. Find property → get premium quote → purchase policy
6. Pay monthly premiums

### 🏢 Landlord
1. Register → Login
2. Add properties (auto-generates **invite code** — share with tenant)
3. View tenant policies on your properties
4. File claims with **AI image analysis** (upload damage photo)

### 🔑 Admin (API-only, no UI)
| Action | Endpoint |
|---|---|
| Review KYC | `GET /api/kyc/pending` |
| Approve/Reject KYC | `PUT /api/kyc/:id/review` |
| Activate policies | `PUT /api/policies/:id/activate` |
| Review claims | `GET /api/claims/pending` |
| Approve/Reject claims | `PUT /api/claims/:id/review` |

---

## 🤖 AI Systems

### Tenant Risk Scoring (`POST /predict-risk`)
- **Model:** Random Forest (100 trees, synthetic dataset of 5,000 samples)
- **Input:** age, monthly_income, employment_type, credit_score, past_defaults, city_tier
- **Output:** risk_score (0–100), risk_category (LOW/MEDIUM/HIGH)

### Claim Image Analysis (`POST /analyze-claim`)
- **Model:** Random Forest + 12 image statistical features (no GPU needed)
- **Features extracted:** brightness, edge density, saturation, dark pixel ratio (via Pillow)
- **Output:** damage_detected, confidence, severity (NONE/LOW/HIGH), fraud_risk (LOW/MEDIUM/HIGH)
- **Fraud detection:** Low-entropy images (stock photos/screenshots) flagged automatically

---

## 🗄️ Database Schema

| Table | Key Columns |
|---|---|
| `Users` | user_id, name, email, password_hash, role, risk_score, risk_category |
| `KYC` | kyc_id, user_id, pan_number, id_document_url, status (pending/approved/rejected) |
| `Properties` | property_id, owner_id, address, rent_amount, estimated_deposit, **invite_code** |
| `Policies` | policy_id, tenant_id, property_id, premium_amount, coverage_amount, status |
| `Payments` | payment_id, policy_id, amount, payment_date |
| `Claims` | claim_id, policy_id, landlord_id, amount, status, **damage_detected**, **confidence**, **severity**, **fraud_risk**, **image_path** |
| `Risk_Assessments` | assessment_id, tenant_id, risk_score, risk_category |

---

## 🔗 API Reference

### Auth
| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login (returns JWT) |
| GET | `/api/auth/profile` | Get logged-in user profile |

### Properties
| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/properties` | Create property (landlord) |
| GET | `/api/properties/mine` | Get own properties |
| GET | `/api/properties/invite/:code` | Lookup by invite code (tenant) |
| DELETE | `/api/properties/:id` | Delete property |

### Claims (with AI)
| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/claims` | File claim + optional image upload |
| GET | `/api/claims/me` | Get landlord's claims |

---

## 🛠️ Common Issues

| Problem | Fix |
|---|---|
| `Server error creating property` | Run `node backend/alter_db.js` to add `invite_code` column |
| `Claim classifier not found` | Run `python train_claim_model.py` in ml-service/ |
| `Risk model not found` | Run `python train.py` in ml-service/ |
| PowerShell script not recognized | Use `python .\train.py` (prefix with `.\`) |
| Port already in use | Kill process: `npx kill-port 5000 5173 8000` |

---

## 🔒 Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `5000` | Backend server port |
| `DATABASE_URL` | — | PostgreSQL connection string |
| `JWT_SECRET` | — | Secret for signing JWT tokens |
| `ML_SERVICE_URL` | `http://localhost:8000` | ML service base URL |
