# Kishan Sathi (किसान साथी) — Nepali IVR Voice Audio Prompts

13 natural offline Nepali voice prompt MP3s (synthesized with `ne-NP-HemkalaNeural`
via `edge-tts`) are bundled right inside this folder and enabled by default
(`HAS_AUDIO_CLIPS = true` in `js/data.js`).

They work **100% offline** in Brave, Chrome, Edge, Firefox, Safari, and mobile
browsers — no internet connection or OS Nepali voice pack is needed.

## Bundled Clips

- `welcome.mp3` — Main menu welcome (options 1–4, 9).
- `crop_select.mp3` — Crop menu for keys 1–8 (आलु, गोलभेँडा, प्याज, बन्दा, काउली, धान, गाजर, हरियो खुर्सानी) and 0 for Main Menu.
- `price_notice.mp3` — Honest price readout guidance (dynamic prices are shown accurately on screen, never faked by static audio).
- `enter_qty.mp3` — Quantity entry with `*` decimal and `#` confirm (example `1*5#` for 1.5 kg).
- `enter_price.mp3` — Asking price entry in NPR/kg with `#` confirm.
- `review_prompt.mp3` — Review details on screen; press 1 to confirm, 2 to cancel.
- `success.mp3` — Listing published confirmation.
- `cancelled.mp3` — Draft cancelled safely.
- `supply_category.mp3` — Supply categories: 1 Fertilizer, 2 Seeds, 3 Tools & Irrigation.
- `supply_qty.mp3` — Enter whole unit count and press `#`.
- `supply_success.mp3` — Simulated supply request saved.
- `assistance.mp3` — Browser IVR simulator & fictional 55555 explanation.
- `unverified.mp3` — Verified farmer required notice.

## Swapping in Team-Recorded Audio (For Hackathon Day)

To use your teammates' own natural recordings, simply replace any `.mp3` file
above with a recording using the exact same filename (keeping `HAS_AUDIO_CLIPS = true`
in `js/data.js`).

## Dynamic Voice Parts (`assets/audio/parts/`)

145 small Nepali voice part MP3s (`num_0`–`num_100`, `num_hundred`, `num_thousand`,
`num_point`, 3 markets, 12 crops, 9 supplies, and 17 connecting phrases) live in
`assets/audio/parts/`. `js/ivr.js` stitches them together back-to-back so **live
market prices (e.g. Tomato NPR 65), fractional review totals (1.5 kg, NPR 50,
NPR 75), and supply orders** are all spoken aloud accurately in Nepali, 100% offline.
