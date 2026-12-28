# LocalMove — Food Delivery & Rideshare (Offline + UPI Prototype)

A working, offline-first **Food Delivery + Rideshare + UPI Direct-Pay** PWA prototype built as a companion to the [Food Delivery & Rideshare Build Hub](https://github.com/pandaucreator/Food-Delivery-with-Rideshare-using-offline-and-online-transportation-).

## Features

- **Food Delivery:** Browse local kitchens, filter by cuisine or dish, manage your cart, and pay vendors directly via UPI (0% platform gateway fee).
- **Rideshare:** Interactive pickup/drop-off & distance estimator for Auto, Moto, and Mini Cab with live fare calculation.
- **Offline-First + Bitchat Mesh Simulation:**
  - Switch between **Online**, **Weak Signal**, and **Offline Mesh** modes in the top bar.
  - Persists orders & ride requests in **IndexedDB** (`localStorage` fallback) and caches the app shell via a **Service Worker** (`sw.js`).
  - Simulates a 4-hop Bluetooth Low Energy mesh relay when offline, and syncs live across multiple browser tabs using `BroadcastChannel`.
- **UPI Direct-Pay QR (₹2,000 UPI Lite check):**
  - Generates real, scannable `upi://pay?...` QR codes on `<canvas>` 100% offline (`js/qr.js`, zero external dependencies).
  - Highlights the ₹2,000 UPI Lite / fee-free threshold.
- **Multi-Role Dispatch:** Switch between **Customer**, **Driver / Rider**, and **Vendor** views (or open two tabs side by side) to accept rides, prepare orders, and complete deliveries.

## Run Locally

```bash
python3 -m http.server 8080
```
Then open `http://localhost:8080`.
