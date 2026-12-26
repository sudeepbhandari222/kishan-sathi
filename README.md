# Kishan Sathi (किसान साथी) — Accessible Agricultural Marketplace Prototype

> **One marketplace. Two ways to access it.** Even a farmer using a basic keypad phone can participate in the agricultural marketplace envisioned by Kishan Sathi.

This is a **100% frontend-only, offline-ready** HTML5, CSS3, and Vanilla JavaScript prototype created as a learning and demonstration project for the **HISSAN Inter College Hackathon 2083**.

It has **no backend server, no database server, no paid services, no API keys, no CDN dependencies, and no real telecom connection**. Both the web marketplace and the simulated Nepali keypad phone service (`55555`) read and write the exact same browser `localStorage` store.

---

## 1. How to Run Locally

Always run on `http://localhost` rather than double-clicking `index.html` (`file://`), because browser `localStorage` and cross-tab sync behave consistently on a local HTTP origin.

```bash
cd "c:\Users\HP\OneDrive\Documents\Kishan Sathi"
python -m http.server 8000
```

Then open **http://localhost:8000** in your browser.

---

## 2. Project Structure

```text
Kishan Sathi/
  index.html            # Semantic SPA shell & all views
  style.css             # Mandatory palette variables, editorial layout & responsive rules
  js/
    data.js             # Immutable catalogs (crops, markets, supplies) & fictional seed data
    store.js            # Shared localStorage persistence, validation & cross-tab sync
    charts.js           # Offline retina-aware Canvas 7-day price trend chart
    ivr.js              # Explicit IVR state machine, decimal keypad parser & audio controller
    app.js              # Navigation, marketplace, prices, supplies, dashboard, officer UI
  assets/
    images/             # Local Nepal-focused agricultural photography (no hotlinks)
    audio/              # Ready for optional team-recorded Nepali MP3 voice prompts
  README.md             # This guide
```

---

## 3. Demo Accounts (Fictional Only)

No passwords, real phone numbers, or real citizenship IDs are used.

| Farmer ID | Demo Phone | Name | Locality | Status | Notes |
| --- | --- | --- | --- | --- | --- |
| `KS-0001` | `DEMO-9801` | Ram Bahadur Thapa | Rupandehi — Butwal | **Verified** | Ready for fast hero demo (`1*5#`) |
| `KS-0002` | `DEMO-9802` | Sita Kumari Gurung | Rupandehi — Tilottama | **Pending** | Blocked from publishing until approved |
| `KS-0003` | `DEMO-9803` | Hari Prasad Paudel | Kathmandu — Kirtipur | **Rejected** | Sample rejection reason shown |
| `KS-0004` | `DEMO-9804` | Kamala Devi Magar | Chitwan — Bharatpur | **Verified** | Has seeded IVR listing |

Click **Officer Demo** in the top navigation to review accounts, approve/reject pending farmers, or update sample market prices.

---

## 4. Signature Hero Demo (1.5 kg Potatoes via Keypad)

1. Open **Phone Simulator** in the navigation bar.
2. Leave **Demo Caller** set to `KS-0001 — Ram Bahadur Thapa (VERIFIED)`.
3. Click **Call** (or **Start Simulated Call (55555)**).
4. Press `2` (Sell Produce) → `1` (Potato / आलु).
5. Enter quantity `1*5#` (**1.5 kg**) — `*` inserts a decimal, `#` confirms the field.
6. Enter asking price `50#` (**NPR 50/kg**).
7. Review the read-back screen: **1.5 kg Potato at NPR 50/kg = Est. Total NPR 75**.
8. Press `1` to publish once (repeated `1` presses will not create duplicates).
9. Click **View in Marketplace** (or open a **second tab** at `http://localhost:8000`) to see the listing tagged **Phone IVR 55555** immediately!

### Decimal Keypad Rules (`js/ivr.js`)
- `1*5#` → `1.5`
- `0*5#` → `0.5`
- `2*25#` → `2.25`
- `12#` → `12`
- Rejects empty (`#`), zero (`0#`), leading dot (`*5#`), multiple decimals (`1**5#`), trailing decimal (`1*#`), more than 2 decimal places (`1*234#`), and out-of-range values.
- In menu states, `0` returns to Main Menu and `9` repeats the prompt. In numeric-entry states, `0` and `9` remain pure digits; use **C Clear** and **⌫ Back** to edit.

---

## 5. Where to Change Mock Data

Open **`js/data.js`** to edit:
- `CROP_CATEGORIES` — Produce categories (`Vegetables`, `Leafy Greens`, `Spices & Aromatics`, `Fruits`, `Grains & Pulses`).
- `CROPS` — 12 crops with English/Nepali names, categories, keypad mapping (`1–8`), and local images.
- `MARKETS` — Illustrative demo regional markets (`Butwal`, `Tilottama`, `Kathmandu`).
- `LOCALITIES` — Sample districts/municipalities.
- `SUPPLIES` — 9 seeded fertilizer, compost, seed, and tools/irrigation items (P1 feature).
- `createSeedState()` — Initial 5 demo farmers, 14 active listings, 36 seven-day sample price series, orders, inquiries, and demo SMS notifications (`schemaVersion: 2`, with automatic non-destructive migration from `v1`).

---

## 6. Optional Nepali Voice Recordings (`assets/audio/`)

13 natural offline Nepali voice prompt MP3s are **already bundled** in `assets/audio/` (`HAS_AUDIO_CLIPS = true` in `js/data.js`), so the Phone Simulator speaks Nepali directly in **Brave, Chrome, Edge, Firefox, Safari, and mobile browsers** with no internet connection or OS language pack required.

To replace them with your teammates' own voice recordings before the hackathon, swap any file in `assets/audio/` using the filenames listed in `assets/audio/README.txt` (`welcome.mp3`, `crop_select.mp3`, `price_notice.mp3`, `enter_qty.mp3`, `enter_price.mp3`, `review_prompt.mp3`, `success.mp3`, `cancelled.mp3`, `supply_category.mp3`, `supply_qty.mp3`, `supply_success.mp3`, `assistance.mp3`, `unverified.mp3`).

Dynamic price readouts and review summaries are **never** faked with mismatched static audio — they always render accurately in the transcript, with an optional toggle for experimental Browser Speech Synthesis.

---

## 7. How to Reset Demo Data

Click **Officer Demo** in the top bar, scroll to **Reset Prototype Demo Data**, and click **Reset Demo Data** (with confirmation). This restores the fresh seed state under `localStorage` key `kishansathi-demo-v1`.

---

## 8. Working vs. Simulated (Honest Scope)

| Capability | Actually Working in Prototype | Simulated / Future Production Infrastructure |
| --- | --- | --- |
| Web interface | Responsive multi-view SPA, accessible forms, search/filters | Hosted production service |
| Persistence | Browser `localStorage` (`kishansathi-demo-v1`), reload persistence, same-origin tab sync | Central cloud database & cross-device sync |
| Sign-in | Local demo profile lookup & session switching | Real OTP authentication & secure passwords |
| Verification | Demo officer approve/reject updates Web & IVR immediately | Official municipal agriculture office integration |
| Marketplace | Create/close/filter real local listings from Web & IVR | Real payments, escrow, transport & delivery |
| Market prices | 7-day Canvas chart + table synced with IVR & officer updates | Live official government market feed |
| Keypad phone | Explicit IVR state machine, keyboard + click DTMF, `1*5#` decimals | Telecom short code `55555` & PSTN/DTMF gateway |
| Voice | Local optional MP3 playback + Nepali/English live transcript | Real telephony voice calls & multilingual IVR server |
| Supplies (P1) | Local simulated requests from Web & IVR option `3` | Real agro-dealer stock, checkout & fulfillment |
| Inbox / Inquiries (P1) | Local buyer inquiries & unread demo SMS inbox | Real SMS gateway & external notifications |

---

## 9. Next Steps for a Real Rollout

1. Replace `localStorage` with an authenticated backend API and relational database.
2. Partner with local municipalities or agricultural cooperatives for authorized farmer verification.
3. Connect to verified official daily market price feeds.
4. Integrate a licensed telecom provider for a real short code, DTMF handling, and server-side Nepali audio prompts.
5. Add automated unit tests and accessibility audits before public deployment.
