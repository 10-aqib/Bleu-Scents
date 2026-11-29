# Bleu Scents

A premium Pakistani perfume storefront with real-time 3D glass bottles (Three.js), a full cart and checkout flow, and a small Node.js backend.

## Features

- **Real-time 3D bottles**: procedurally modelled glass (square, hex, round, tall) with refraction, liquid, metal caps and printed labels. No 3D model files needed.
- **Hero showcase**: drag-to-rotate bottle, floating gold dust, auto-cycling signature scents.
- **Scent Lab**: 360° viewer with a notes pyramid, longevity and projection meters.
- **Quick view**: live 3D modal with 50ml/100ml sizes and quantity.
- **Cart**: saved in the browser, with a free-delivery progress bar (free over Rs 5,000).
- **Checkout for Pakistan**: Cash on Delivery, JazzCash, EasyPaisa or bank transfer, plus Pakistani mobile number validation.
- **WhatsApp ordering**: one-tap order message. If the API is unreachable (static hosting), checkout falls back to WhatsApp automatically.
- **Backend**: validates orders and **recalculates prices on the server**, applies rate limits, and stores orders and subscribers in JSON files.
- Responsive, keyboard accessible, and respects reduced motion.

## Run locally

```bash
npm install
npm start
```

Then open http://localhost:3000

## Project structure

```
server.js              Express API + static hosting
data/                  orders.json, subscribers.json (created at runtime, git-ignored)
public/
  index.html
  css/style.css
  js/bottle.js         3D bottle builder, interactive Stage, card snapshot renderer
  js/main.js           UI, cart, checkout, filters, WhatsApp
  data/products.json   Catalogue (single source for frontend + backend)
  data/gifts.json      Gift sets
  data/config.json     Delivery fee, WhatsApp number, payment details
```

## Customise

- **Products, prices and bottle colours**: `public/data/products.json`. `bottle.shape` is `square | hex | round | tall`, and the colours are hex values.
- **WhatsApp number, delivery fee, bank/wallet details**: `public/data/config.json`.
- **Reviews, stats and contact details** in `public/index.html` are placeholders. Replace them with real ones.

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| GET | `/api/products` | Catalogue |
| POST | `/api/orders` | `{ customer, payment, items: [{ id, size, qty }] }` |
| POST | `/api/subscribe` | `{ email }` |
| GET | `/api/orders` | Admin only. Send header `x-admin-key: $ADMIN_KEY` |

Environment variables: `PORT` (default 3000), `ADMIN_KEY` (enables the admin orders list), `DATA_DIR` (where JSON data is stored).

> On serverless hosts such as Vercel, the file system is temporary, so orders saved to JSON will not persist. For production there, connect a database (Firebase, Supabase or MongoDB) in `server.js` (the `db` object), or rely on the WhatsApp fallback.
