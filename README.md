# UratexHub

**UratexHub** is a centralized brand, communication, digital identity, and link management workspace built for Uratex employees. Designed around a clean enterprise dashboard, it brings together employee digital business cards, branded QR code generation, YOURLS (`utx.ph`) URL shortening, standardized email signatures, and brand-compliant Uratex logo exports—backed by **Cloudflare Pages**, **Cloudflare Pages Functions**, and **Cloudflare D1 (SQLite)**.

---

## Key Features

### 1. Dashboard Overview
- **Live Workspace Telemetry**: Tracks total QR codes created, shortened links, exported email signatures, and downloaded brand assets per user.
- **Quick-Launch Directory**: One-click access to all six employee utilities (`Employee Profile`, `Digital Business Card`, `QR Code Generator`, `URL Shortener`, `Email Signature Generator`, and `Uratex Logo Downloader`).
- **Saved Links & Activity Feed**: Searchable overview of saved short links and a chronological workspace activity log synced to D1.

### 2. Employee Profile
- Centralized identity manager for full name, job title, department, Uratex corporate entity, branch/plant office address, email, mobile/work phones, Viber, WhatsApp, LinkedIn, Facebook, and website.
- Profile headshot upload (client-side image compression) and custom public card slug configuration.
- Automatically syncs contact details with both the **Digital Business Card** and **Email Signature Generator**.

### 3. Digital Business Card
- **Public Shareable Card**: Generates a live, mobile-ready digital business card accessible at `/?card=<slug>` or `/#/card/<slug>` with draft/published visibility control.
- **Themes & Animated Headers**: Includes corporate, personal, seasonal, and event card themes, custom header banner uploads with focal-point positioning, and animated canvas banner effects.
- **Instant Sharing & Contact Export**: Branded QR share modal (public card link, direct phone call, or Viber chat), one-tap `.vcf` vCard contact download, and built-in QR code scanner.

### 4. Branded QR Code Generator
- **Payload Types**: Create QR codes for **URLs** (with built-in **UTM campaign parameter builder**), **Plain Text**, **Employee vCard**, and **Email (`mailto:`)**.
- **Brand Styling & Exports**: Customize foreground/background colors, error-correction level, export resolution (`512px`, `1024px`, `2048px`), quiet-zone margin, optional captions, and centered Uratex oval logo overlay. Exports crisp **PNG** and **vector SVG** assets.
- **YOURLS Tracking & Scan Analytics**: Pair URL QR codes with a tracked `utx.ph` short link and inspect scan telemetry (OS, browser, device type, channel, and region).

### 5. URL Shortener (YOURLS `utx.ph` + Portable Links)
- **YOURLS API Integration**: Creates official `utx.ph` short links via `https://utx.ph/yourls-api.php` using server-side passwordless signature authentication, supporting custom keyword slugs and duplicate URL detection.
- **UTM Campaign Builder**: Append `utm_source`, `utm_medium`, and `utm_campaign` tags before shortening.
- **Portable Static Links**: Optional zero-lookup base64 portable URL mode (`/?u=...`) for static redirects.
- **Click Analytics & Export**: Interactive analytics modal syncing live YOURLS `url-stats` click counts alongside country/city, referrer/source, device breakdown, daily click trends, and CSV export. *(Legacy `/s/<slug>` redirects also remain active for existing D1 links.)*

### 6. Email Signature Generator
- Generates standardized corporate email signatures formatted specifically for **Gmail** and **Outlook** using email-safe table markup, Uratex company entities, branch addresses, and the NPC seal.
- Provides live preview, one-click **Rich Copy** (paste directly into Gmail/Outlook settings), raw **HTML Copy**, profile persistence, and reset controls.

### 7. Uratex Logo Downloader & Brand Studio
- **1:1 Asset Customization**: Select official Uratex logo lockups, background treatments, square output sizes, safe-margin ratios, and approved typography/taglines.
- **PDF Brand Guidelines Validator**: Real-time compliance checks against corporate brand rules with one-click auto-conformance.
- **Multi-Format Exports & Matrix**: Export assets in **PNG**, **SVG**, **JPG**, **WEBP**, **GIF**, and **Favicon (`.ico`)**, or inspect all variant combinations in the Export Matrix view.

---

## Authentication & Security

- **Username/Email & Password Auth**: Employees register and sign in with their username or email and password—no external SSO or third-party auth keys required.
- **Password & Session Protection**: Passwords are hashed using **PBKDF2-HMAC-SHA256** (`100,000` iterations, 16-byte random salt, constant-time comparison). Sessions use opaque Bearer tokens stored as SHA-256 hashes in SQLite/D1 and held strictly in browser memory on the client.
- **Server-Side Secrets & Parameterized SQL**: `YOURLS_SIGNATURE` stays strictly on the server (Cloudflare Pages Secrets / `.env`), destination and API URLs are validated against private/loopback targets, and all database queries are parameterized.

---

## Tech Stack & Project Structure

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Recharts, `qrcode`, `jsqr`, `gifenc`
- **Cloudflare Runtime**: Cloudflare Pages (static `/dist` assets) + Cloudflare Pages Functions (`/functions`) + Cloudflare D1 SQLite (`DB` binding)
- **Local Dev Runtime**: Express (`server.ts`) + Node `node:sqlite` (`shared/nodeSqliteAdapter.ts`) + Vite middleware

```text
├── functions/                  # Cloudflare Pages Functions (API routes + /s/:slug redirect)
│   ├── _lib/cfContext.ts       # D1 binding, Bearer auth, JSON & origin helpers
│   ├── api/                    # auth/, cards/, links/, qr/, analytics/, profile, signature, workspace
│   └── s/[slug].ts             # Legacy /s/:slug redirect & click tracker
├── shared/                     # Runtime-agnostic logic shared by Cloudflare Functions & Node
│   ├── crypto.ts               # Web Crypto PBKDF2 password hashing & SHA-256 token helpers
│   ├── shortenerLogic.ts       # URL validation, slug sanitization, geo/UA classification
│   ├── yourlsClient.ts         # YOURLS API client (shorten + url-stats + SSRF checks)
│   ├── shortLinkService.ts     # YOURLS / native / portable link orchestration
│   ├── suiteRepository.ts      # Parameterized D1/SQLite persistence layer
│   └── *.test.ts               # Node test runner unit tests
├── src/
│   ├── components/             # Layout, AuthGate, DigitalCardPreview, modals, studio panels
│   ├── constants/              # Uratex company entities, branch addresses, card themes
│   ├── contexts/               # AuthContext (in-memory session management)
│   ├── services/               # suiteApiService.ts API client
│   ├── types/                  # TypeScript models for workspace & brand tools
│   ├── utils/                  # QR rendering, vCard, logo SVG/ICO/GIF exporters, analytics
│   └── views/                  # All workspace views & public business card page
├── public/assets/              # Static brand & default card banner assets
├── schema.sql                  # Cloudflare D1 / SQLite database schema (10 tables)
├── server.ts                   # Local Express + Vite + node:sqlite development server
├── wrangler.toml               # Cloudflare Pages & D1 database binding configuration
└── .env.example                # Environment variable template
```

---

## Local Development Setup

### Prerequisites
- **Node.js `>= 22.14`** (required for built-in `node:sqlite`)
- **Bun** (recommended, matching `bun.lock`) or **npm**

### 1. Install Dependencies
```bash
bun install
# or: npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your YOURLS secret signature token:
```env
APP_URL="http://localhost:3000"
YOURLS_API_URL="https://utx.ph/yourls-api.php"
YOURLS_SIGNATURE="your_yourls_secret_signature"
```
> **Note:** On first startup, `server.ts` automatically creates `./data/uratexhub.sqlite` and initializes all 10 tables from `schema.sql`.

### 3. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

### 4. Run Checks & Tests
```bash
npm run lint                                                    # TypeScript type-check (tsc --noEmit)
npm run build                                                   # Production Vite build into dist/
npx tsx --test shared/shortenerLogic.test.ts shared/suiteRepository.test.ts shared/yourlsClient.test.ts
```

---

## Deploying to Cloudflare Pages + D1

1. **Initialize the D1 Schema**
   Run `schema.sql` against your `uratex-hub-db` D1 database via the Cloudflare D1 Console or Wrangler CLI:
   ```bash
   npx wrangler d1 execute uratex-hub-db --remote --file=schema.sql
   ```
   *(If your database was already created prior to the YOURLS update, UratexHub automatically remains compatible with the existing `short_links` table.)*

2. **Verify `wrangler.toml`**
   `wrangler.toml` configures `pages_build_output_dir = "dist"` and binds your Cloudflare D1 database (`uratex-hub-db`) to `DB`.

3. **Set Cloudflare Pages Environment Variables**
   In **Cloudflare Dashboard -> Workers & Pages -> UratexHub -> Settings -> Environment variables**, configure:
   - `YOURLS_API_URL` *(Plaintext)*: `https://utx.ph/yourls-api.php`
   - `YOURLS_SIGNATURE` *(Encrypted Secret)*: your YOURLS secret signature token
   - `APP_URL` *(Optional)*: your custom production domain (e.g., `https://hub.uratex.com.ph`)

4. **Build Settings in Cloudflare Pages**
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
