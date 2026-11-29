# 🏛️ Digital Queue Management System (DQMS) for Government Offices

A focused, robust, and production-ready Digital Queue Management System built specifically for government citizen service centers (Seva Kendras, Collectorates, Municipal Councils, Transport / DMV Offices, and Civil Registries).

Built strictly with **essential government workflows** without unnecessary bloated dependencies or gimmicks.

---

## 🌟 Core Government Features ("Proper Things")

1. **Comprehensive Unified Home Page (`/`) with Live Search-As-You-Type**:
   - **Real-Time Live Search Bar**: Instant searching across Token Numbers (e.g. `REV-101`), Citizen Names, Mobile Numbers, Service Departments, and Counters.
   - **Live Results Dropdown**: Displays current status (Waiting, Called, Serving, Completed), assigned counter, people ahead in line, and estimated wait duration.
   - **Integrated Section Navigation**: Direct jump pills to Live Search, Kiosk Dispenser, Waiting Screen, Officer Desk, Admin Oversight, and Services Guide.

2. **Citizen Self-Service Kiosk (`/kiosk.html` & Section on Home Page)**:
   - **Service Department Selection**: Touch-screen cards for Revenue & Land Records, Civil Registry & Identity, Transport & Licenses, Social Welfare & Pensions, Public Grievance & Cashier.
   - **Mandatory Priority Queueing**: Dedicated passes for **Senior Citizens (60+)**, **Differently Abled (PwD)**, and **Expectant Mothers**.
   - **Thermal Receipt Slip Printing**: Styled specifically via CSS `@media print` for standard 80mm POS thermal receipt rolls and standard printers with official government emblems, barcodes, and wait estimations.

3. **Public Waiting Hall TV Display (`/display.html` & Section on Home Page)**:
   - **1080p / 4K TV Optimized Layout**: High-contrast, large-typography numbers easily legible from 30+ feet across waiting halls.
   - **Integrated Audio Announcer (`audio.js`)**:
     - Dual-tone "Ding-Dong" chime synthesized directly using the browser **Web Audio API** (zero external mp3/audio files needed; 100% offline capable).
     - Text-to-Speech Voice Announcement ("Token number R-E-V 1 0 1, please proceed to Counter Number 1").
   - **Now Serving Matrix & Upcoming Queue**: Live counter-by-counter cards with flashing visual alerts upon call/recall.

4. **Counter Officer Workstation (`/counter.html` & Section on Home Page)**:
   - **Role-based Counter Selection**: Counters 01 through 06 with assigned department pools.
   - **Token Selection Options**:
     - 🎯 **Select Token After Service Completion**: When completing any token, the officer can select which waiting citizen to call next directly from a dropdown, auto-call next in priority line, or stay available.
     - 📋 **Direct Waiting Token Selector**: When desk is available, a dropdown allows selecting any specific citizen waiting in queue.
     - 📢 **Instant Row Call**: Direct "Call" action on each waiting citizen card in the queue list.
   - **Lifecycle Actions**:
     - 📢 **Call Next / Call Selected**: Smart priority queueing or direct officer choice.
     - 🔁 **Recall**: Re-triggers TV screen chime and vocal announcement.
     - ▶️ **Start Service**: Starts active service duration stopwatch.
     - ✅ **Complete Service**: Disposes application with resolution notes and immediate next token selection.
     - ⏭️ **No-Show / Skip**: Records absent citizens with reasons.
     - 🔀 **Inter-Department Transfer**: Transfers citizens to secondary counters (e.g. Document Verification &rarr; Fee Cashier Counter) with priority.

5. **District Supervisor & Admin Center (`/admin.html`)**:
   - **Administrator Token Authority (Complete & Confirm)**:
     - ⚡ **Direct Token Completion & Confirmation**: Admin has supreme authority to complete and officially confirm any active token (`WAITING`, `CALLED`, `SERVING`) with resolution notes.
     - ✍️ **Official Confirmation & Sign-Off**: Admin can review and confirm completed citizen applications, giving the official `✓ Admin Confirmed` seal.
     - 📑 **Batch Confirmation**: One-click confirmation of all pending completed services.
     - ➕ **Direct Token Dispensation**: Admin can directly issue standard or priority tokens from the admin panel.
     - 🔄 **Queue Re-open**: Authority to restore missed/no-show tokens back into the active queue with priority.
   - **Live KPIs**: Total issued, waiting count, active serving, completed count, admin confirmed, pending confirmation, no-show rate, and average wait time.
   - **Live Counter Surveillance**: Status matrix (Open, Paused/Break, Closed) of all operational counters with direct 1-click token completion.
   - **Daily Master Token Audit Register**: Filterable table with full lifecycle timestamps (Issued, Called, Served, Completed, Confirmed).
   - **Official CSV Export**: One-click download of daily queue logs formatted with official confirmation records.
   - **Queue Control**: Daily queue reset and 1-click test queue seeder.

5. **Real-time Synchronization**:
   - Powered by WebSocket (`Socket.io`) for zero-lag instant updates across kiosks, TV displays, officer desks, and admin screens.

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js** (v18, v20, v22, or v24)
- **NPM**

### 2. Start the Server
```bash
npm start
```
The server will start on `http://localhost:3000`.

### 3. Open the Terminals
- **Central Navigation Portal**: `http://localhost:3000/`
- **Citizen Token Kiosk**: `http://localhost:3000/kiosk.html`
- **Waiting Hall TV Display**: `http://localhost:3000/display.html`
- **Counter Officer Workstation**: `http://localhost:3000/counter.html`
- **Supervisor & Admin Center**: `http://localhost:3000/admin.html`

---

## 🔐 User & Admin Login System

The system includes a role-based authentication and access control architecture:

### 1. Default User Accounts
| Role | Username | Password | Full Name & Title | Access Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Administrator** | `admin` | `admin123` | District Administrator / Magistrate | Full authority: Admin Center, official token confirmation, token completion, batch confirm, user management, queue reset, CSV export |
| **Counter Officer** | `user` | `user123` | A. Sharma (Revenue Officer) | Counter Desk terminal, selective calling, stopwatch, transfer, desk completion |
| **Counter Officer 2** | `officer` | `officer123` | V. Patel (Identity Registrar) | Counter Desk terminal operations |
| **Citizen User** | `citizen` | `citizen123` | Citizen Resident | Portal personal token lookup, self-registration |

### 2. Access Controls
- **Public Terminals (No login required)**:
  - 🔍 **Live Search & Portal**: Search tokens and view live status
  - 🖨️ **Citizen Kiosk**: Issue standard and priority tokens
  - 📺 **Waiting TV Display**: Audio announcements, chimes, and display board
- **Staff-Protected Terminals**:
  - 👨‍💼 **Counter Officer Desk**: Requires `officer` or `admin` authentication.
- **Admin-Protected Terminals**:
  - 📊 **Admin Center (`/admin.html`)**: **Exclusively restricted to District Administrators (`admin`)**. Non-admin accounts (counter officers and citizens) cannot access or view the Admin section. The Admin navigation tab is hidden for non-admin accounts, direct URL access is blocked by an administrative barrier, and all `/api/admin/*` and user management endpoints strictly return `403 Forbidden` if accessed without an administrator session.

### 3. User Management (Admin Center)
- District Administrators can add, view, and remove staff/officer user accounts directly from the **User & Staff Management** section in the Admin Center.
- New officers can be bound to specific counter desks.


---

## 📂 Project Architecture

```
g:\tocken\
├── server.js               # Express HTTP server + Socket.io event engine
├── package.json            # Node project configuration
├── test_queue.js           # Verification test suite for queue lifecycle
├── README.md               # Documentation and operating guide
├── data/
│   ├── queue-store.js      # Queue engine, priority algorithm, persistence
│   └── queue_db.json       # JSON database storage
└── public/
    ├── index.html          # Main portal launchpad
    ├── kiosk.html          # Citizen touch dispenser
    ├── display.html        # Waiting hall TV screen
    ├── counter.html        # Counter officer terminal
    ├── admin.html          # Supervisor & admin center
    ├── css/
    │   ├── common.css      # Government theme, cards, badges, 80mm print slip
    │   └── display.css     # 1080p high-contrast TV display stylesheet
    └── js/
        ├── audio.js        # Web Audio API chime + SpeechSynthesis engine
        ├── kiosk.js        # Kiosk frontend controller
        ├── display.js      # Public TV display controller
        ├── counter.js      # Officer counter controller & timers
        └── admin.js        # Admin analytics, matrix & CSV exporter
```

---

## 🏛️ Government Departments Configured

| Code | Department Name | Purpose | Assigned Counters |
|---|---|---|---|
| **REV** | Revenue & Land Records | Mutation, property tax, deeds, encumbrance | Counter 01, Counter 05 |
| **ID** | Civil Registry & Identity | National ID / Aadhaar, birth/death certificates | Counter 02, Counter 05 |
| **TRN** | Transport & Driving Licenses | Driving permits, licenses, vehicle registrations | Counter 03 |
| **WEL** | Social Welfare & Pensions | Senior pensions, disability assistance, ration | Counter 04, Counter 05 |
| **PGR** | Public Grievance & Cashier | Complaints, RTI, official government fee collection | Counter 06 |

---

## ♿ Priority Queueing Rules

According to government accessibility guidelines:
- Citizens selecting **Senior Citizen (60+)**, **Differently Abled (PwD)**, or **Expectant Mother** are tagged with priority.
- Transferred tokens from other departments receive elevated priority tier.
- When an officer clicks **Call Next**, the queue engine automatically pulls from the priority tier first before general FIFO tokens.
