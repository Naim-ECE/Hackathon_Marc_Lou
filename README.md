# Krishi Connect: Architecture
 
Agri-input and produce marketplace for Bangladesh. Farmers do not need smartphones: village agents, SMS/IVR and drivers carry the digital layer.
 
## 1. System Architecture
 
```mermaid
flowchart TD
  subgraph ACTORS["Actors"]
    F["Farmer<br/>(feature phone)"]
    AG["Village Agent"]
    VD["Input Dealer / Vendor"]
    BY["Bulk Buyer"]
    DR["Driver<br/>(pickup / van)"]
    AD["Admin"]
  end
 
  subgraph CHANNELS["Access Channels"]
    WEB["Next.js Web App<br/>Bangla UI, mobile-first"]
    IVR["SMS / IVR Gateway<br/>(mock adapter)"]
  end
 
  subgraph BACKEND["Express API (Node.js)"]
    AUTH["Auth Middleware<br/>Firebase ID token + RBAC"]
    REST["REST Routes<br/>listings, orders, prices, users"]
    SIO["Socket.IO Server<br/>real-time events"]
    PAY["Payment Service"]
    AIS["AI Service"]
    GEO["Location Service"]
  end
 
  subgraph EXT["External Services"]
    FB["Firebase Auth<br/>Google sign-in"]
    CLD["Cloudinary<br/>image storage"]
    NEON[("Neon PostgreSQL")]
    SSL["SSLCommerz<br/>bKash, Nagad, cards"]
    LLM["Gemini API"]
    OSM["OpenStreetMap tiles<br/>via Leaflet"]
  end
 
  F -->|"call / SMS"| IVR
  F -->|"in person / phone"| AG
  IVR --> REST
  AG --> WEB
  VD --> WEB
  BY --> WEB
  DR --> WEB
  AD --> WEB
 
  WEB -->|"Google sign-in"| FB
  WEB -->|"REST + Bearer ID token"| AUTH
  AUTH -->|"verify token (Admin SDK)"| FB
  AUTH --> REST
  WEB <-->|"WebSocket (token handshake)"| SIO
 
  REST --> PAY
  REST --> AIS
  REST --> GEO
  REST --> NEON
  SIO --> NEON
 
  PAY <-->|"init + IPN webhook"| SSL
  AIS --> LLM
  GEO --> NEON
  WEB -->|"signed direct upload"| CLD
  WEB --> OSM
```
 
## 2. Produce Order Lifecycle
 
```mermaid
sequenceDiagram
  autonumber
  participant F as Farmer
  participant A as Agent
  participant API as Express API
  participant DB as Neon DB
  participant B as Buyer
  participant P as SSLCommerz
  participant D as Driver
 
  F->>A: Wants to sell produce (phone or in person)
  A->>API: Create listing (crop, qty, price, location, photo)
  API->>DB: Save listing
  API-->>B: Socket event listing:new
  B->>API: Place bid or order
  API->>DB: Save bid
  API-->>A: Socket event bid:new
  A->>F: Confirms price by phone
  A->>API: Accept bid
  API->>P: Init payment session
  P-->>B: Payment page (bKash / Nagad / card) or COD
  P->>API: IPN webhook (validated server-side)
  API->>DB: Mark order PAID, record commission
  API-->>A: Socket event order:paid
  API-->>D: Socket event delivery:assigned
  D->>API: Pickup and live location updates
  API-->>B: Socket event order:status
  D->>API: Mark delivered
  API->>DB: Mark DELIVERED, credit agent and farmer ledger
```
 
## 3. Authentication and Roles
 
```mermaid
flowchart LR
  U["User"] -->|"Google sign-in"| FBC["Firebase Client SDK"]
  FBC -->|"ID token"| NX["Next.js"]
  NX -->|"Authorization: Bearer token"| MW["Express auth middleware"]
  MW -->|"verifyIdToken"| FBA["Firebase Admin SDK"]
  MW -->|"load role + status"| DB[("Neon PostgreSQL")]
  MW --> RBAC{"Role allowed?"}
  RBAC -->|"yes"| H["Route handler"]
  RBAC -->|"no"| X["403 Forbidden"]
```
 
Roles: `BUYER`, `AGENT`, `VENDOR`, `DRIVER`, `ADMIN`. Vendors, agents and drivers stay `PENDING` until an admin approves them.
 
## 4. Deployment (Render Free)
 
```mermaid
flowchart LR
  GH["GitHub monorepo<br/>client/ server/ render.yaml"] -->|"auto deploy"| RC["Render Web Service<br/>client (Next.js)"]
  GH -->|"auto deploy"| RS["Render Web Service<br/>server (Express + Socket.IO)"]
  RC -->|"HTTPS + WSS"| RS
  RS --> NEON[("Neon PostgreSQL")]
  RS --> CLD["Cloudinary"]
  RS --> FBA["Firebase Admin"]
  RS --> SSL["SSLCommerz"]
  RS --> LLM["Gemini API"]
  UP["Uptime pinger<br/>every 5 min"] -->|"GET /health"| RS
  UP -->|"GET /"| RC
```
 
## Tech Stack
 
| Layer | Choice |
|---|---|
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| Real-time | Socket.IO |
| Database | Neon PostgreSQL via Prisma |
| Auth | Firebase Auth (Google), server-side token verification, RBAC in DB |
| Images | Cloudinary (signed uploads) |
| Payments | SSLCommerz (bKash, Nagad, cards) plus Cash on Delivery |
| AI | Gemini API: Bangla market advisor, crop-disease diagnosis from photo |
| Location | Browser Geolocation, Leaflet, OpenStreetMap, Haversine search |
| SMS / IVR | Adapter interface with mock provider |
| Hosting | Render free web services |
 
