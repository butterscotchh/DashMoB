# Dashboard Monitoring Branch (DashMoB)

DashMoB was built to digitize and simplify branch performance monitoring for **BSI KCP Jakarta Tempo Pavillion 2 (Area Jakarta Saharjo)** that was previously managed manually through spreadsheets and presentation reports. The system centralizes key financial and operational metrics into a responsive dashboard, enabling automated MTD/YTD and target achievement calculations, PDF report auto-import, one-click landscape PNG/PDF export, activity tracking, and secure access from both desktop and mobile devices.

> ⚠️ DISCLAIMER
>
> This project was developed during an internship at Bank Syariah Indonesia (BSI) for educational and portfolio purposes.
>
> - The BSI logo and trademark belong to Bank Syariah Indonesia.
> - All data displayed in this repository are dummy/simulated data.
> - No confidential or production banking data is included.
> - This repository is not affiliated with or officially endorsed by Bank Syariah Indonesia.

---

# Project Overview

This dashboard was created to simplify daily branch performance monitoring and reporting. Staff only need to upload a branch performance PDF report or enter core realization numbers, and all summaries, compositions, MTD/YTD movements, target achievements, and downloadable landscape reports are calculated and rendered automatically.

## Main Features

- Secure JWT Authentication (`HttpOnly` cookie & first-run admin setup)
- Executive Dashboard Summary & Composition Charts
- HD Landscape PNG & A4 PDF Summary Export
- PDF Performance Report Auto-Import & Batch Save
- Unified Multi-Module Data Input (DPK, PBY, Kol. 2, NPF) & Data Reset
- DPK, Tabungan Khusus (Haji, Bisnis, Emas), PBY, Kol. 2, and NPF Monitoring Dashboards
- Chronological Period Sorting & Dynamic MTD/YTD Baseline Calculations
- CRUD Data Management
- Activity Logging
- Profile & Password Management
- Mobile-First Responsive Design

# Demo Preview

## 1. Login Authentication

User authentication using JWT-based login system.

![Login Demo](./client/demo/login.gif)

---

## 2. Dashboard Overview

Overview of branch performance metrics and summary information.

![Dashboard Overview](./client/demo/dashboard-overview.gif)

---

## 3. Navigation Between Monitoring Sections

Switching between DPK, PBY, KOL2, NPF, and other monitoring modules.

![Section Navigation](./client/demo/section-navigation.gif)

---

## 4. DPK Monitoring Dashboard

Monitoring DPK performance, CASA, Giro, Deposito, and Tabungan metrics.

![DPK Dashboard](./client/demo/dpk-dashboard.gif)

---

## 5. DPK Data Input & Management

Creating and updating DPK data through the management interface.

<p align="center">
  <img src="./client/demo/dpk-input.gif" width="45%">
  <img src="./client/demo/dpk-edit.gif" width="45%">
</p>

---

## 6. Profile Management

User profile management and password update functionality.

![Profile Management](./client/demo/profile-management.gif)

---

# Tech Stack

## Frontend

- React.js (v19)
- React Router DOM
- Tailwind CSS
- Axios
- Lucide React
- html-to-image
- jsPDF

## Backend

- Node.js (>= 22)
- Express.js
- MySQL (`mysql2`) + In-Memory Mock DB fallback (`mockDb.js`)
- pdfjs-dist (PDF report parsing)
- JWT Authentication (`HttpOnly` cookie)
- bcryptjs
- CORS

---

# Folder Structure

```text
.
├── client/
│   ├── demo/
│   ├── public/
│   │   └── pic/
│   ├── src/
│   │   ├── components/
│   │   │   ├── AppShell.jsx
│   │   │   ├── DashboardDPK.jsx
│   │   │   ├── DashboardKol2.jsx
│   │   │   ├── DashboardNPF.jsx
│   │   │   ├── DashboardPBY.jsx
│   │   │   ├── DashboardSummary.jsx
│   │   │   ├── InputDPK.jsx
│   │   │   ├── InputKol2.jsx
│   │   │   ├── InputNPF.jsx
│   │   │   ├── InputPBY.jsx
│   │   │   ├── ProtectedRoute.jsx
│   │   │   └── UnifiedInput.jsx
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Input.jsx
│   │   │   ├── Login.jsx
│   │   │   └── Profile.jsx
│   │   ├── services/
│   │   │   └── auth.js
│   │   ├── utils/
│   │   │   └── periodUtils.js
│   │   ├── App.jsx
│   │   ├── firebase.js
│   │   ├── index.css
│   │   └── index.jsx
│   └── package.json
│
├── server/
│   ├── firebase/
│   │   ├── firebase-applet-config.json
│   │   ├── firebase-blueprint.json
│   │   ├── firestore.rules
│   │   └── security_spec.md
│   ├── mockDb.js
│   ├── pdfParser.js
│   ├── server.js
│   └── package.json
│
├── package.json
└── README.md
```

---

# Installation

## Clone Repository

```bash
git clone https://github.com/butterscotchh/dashboard-branch.git

cd dashboard-branch
```

---

## Install Dependencies

Run from the root workspace directory to install dependencies across the root, `client`, and `server` workspaces:

```bash
npm install
```

Create `.env` in the root directory based on `.env.example`:

```env
DB_HOST=
DB_NAME=
DB_PASSWORD=
DB_PORT=
DB_USER=
JWT_SECRET=
ADMIN_PASSWORD=
APP_URL=http://localhost:3000
REACT_APP_API_URL=
```

> If `DB_HOST`, `DB_USER`, or `DB_NAME` are left empty, the backend automatically starts in demo mode using the built-in in-memory mock database (`server/mockDb.js`). If `ADMIN_PASSWORD` is omitted, you can create the admin password on first visit via the login page activation flow.

---

## Run Application (Full-Stack)

Build the frontend and start the Express server (serves both API and React SPA):

```bash
npm run build
npm start
```

Or run in development mode (auto-builds when `client/src` or `client/public` changes):

```bash
npm run dev
```

Application runs on:

```text
http://localhost:3000
```

---

## Frontend Development Server (Optional)

If you want to run the React development server separately during UI work:

```bash
cd client
npm start
```

---

# API Overview

## Authentication & Setup

- `GET /api/auth/setup-status`
- `POST /api/auth/setup-admin`
- `POST /api/login`
- `GET /api/verify-token`
- `POST /api/logout`

## Health & Dashboard

- `GET /api/health`
- `GET /api/test-db`
- `GET /api/dashboard`
- `GET /api/my-branch`
- `GET /api/branch-data`

## DPK

- `GET /api/dpk`
- `GET /api/dpk/:period`
- `POST /api/dpk`
- `DELETE /api/dpk/:period`

## Tabungan

- `GET /api/tabungan`
- `GET /api/tabungan/:period`
- `POST /api/tabungan`
- `DELETE /api/tabungan/:period`

## PBY

- `GET /api/pby`
- `GET /api/pby/:period`
- `POST /api/pby`
- `DELETE /api/pby/:period`

## KOL2

- `GET /api/kol2`
- `GET /api/kol2/:period`
- `POST /api/kol2`
- `DELETE /api/kol2/:period`

## NPF

- `GET /api/npf`
- `GET /api/npf/:period`
- `POST /api/npf`
- `DELETE /api/npf/:period`

## PDF Import & Batch Data

- `POST /api/import-pdf/parse`
- `POST /api/data/batch-save`
- `DELETE /api/data/reset`

## Activity Logs

- `GET /api/activity-logs`
- `GET /api/activity-logs/my`
- `GET /api/activity-logs/stats`
- `POST /api/activity-logs`

## User Profile

- `GET /api/profile`
- `GET /api/users/me`
- `PATCH /api/users/profile`
- `PATCH /api/users/password`

---

# Database

The application uses MySQL (with an automatic in-memory mock database fallback in `server/mockDb.js` for local/demo setups) with the following main tables:

- `users`
- `activity_logs`
- `dpk_data`
- `tabungan_data`
- `pby_data`
- `kol2_data`
- `npf_data`

The complete SQL dump/schema has been omitted from this public repository for simplicity.

---

# Project Status

Implemented features:

- JWT Authentication (`HttpOnly` Cookie) & First-Run Admin Setup
- Single Admin Branch Mode (KCP Jakarta Tempo Pavillion 2)
- Executive Summary Dashboard & Composition Charts
- Landscape HD PNG & A4 PDF Report Export
- PDF Performance Report Auto-Import (`pdfjs-dist`) & Batch Save
- Unified Multi-Section Data Input & One-Click Data Reset
- DPK, Tabungan Khusus, PBY, Kol. 2, & NPF Monitoring
- Activity Logging & Profile Management
- Mobile-First Responsive UI (Compact Cards & Sticky-Column Tables)
- REST API & MySQL Integration (with In-Memory Mock Fallback)

---

# Future Improvements

- Export Excel (`.xlsx`)
- Multi-Branch Comparison & Switching
- Role-Based Access Control (Multi-User)
- Real-Time Notifications
- Automated End-to-End Testing

---

# What I Learned

This project gave me hands-on experience in:

- Full Stack Development
- REST API Development
- React.js & Tailwind CSS Development
- Express.js
- MySQL Database Design
- Authentication using JWT & `HttpOnly` Cookies
- Password Hashing (`bcryptjs`)
- PDF Data Extraction (`pdfjs-dist`)
- Client-Side HD PNG & Landscape PDF Export (`html-to-image` & `jsPDF`)
- Mobile-First Responsive UI Design
- Git Version Control
- Software Documentation

---

# Acknowledgments

Special thanks to:

- Bank Syariah Indonesia (BSI)
- My internship supervisor and mentor
- The branch team for valuable feedback and guidance

---

# License

This repository is shared for educational, learning, and portfolio purposes.

You are welcome to use this source code as a reference, learning resource, or starting template for your own projects. Modification and further development of the code are encouraged.

The Bank Syariah Indonesia (BSI) name, logo, trademarks, and any related brand assets remain the property of Bank Syariah Indonesia and are not included in this permission.

All data displayed in this project are simulated and provided for demonstration purposes only.

---

# Author

**Abthal Akbar**

Full Stack Developer Intern / Junior Sales Marketing

Email: abthalakbar@gmail.com

LinkedIn:
https://linkedin.com/in/abthal-akbar

GitHub:
https://github.com/butterscotchh

---

If you find this project useful, feel free to leave a ⭐ on the repository.
