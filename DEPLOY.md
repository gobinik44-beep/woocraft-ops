# WooCraft Ops — Deployment Guide

Static site (`site/`), zero build step, zero npm dependencies.

## Option 1: GitHub Pages (`https://gobinik44-beep.github.io/woocraft-ops/`)
1. Create public repo `gobinik44-beep/woocraft-ops` (separate from root `gobinik44-beep.github.io`).
2. Push contents of `site/` (plus `.nojekyll`) to `main`.
3. Enable **Settings → Pages → Deploy from branch (`main`, `/`)**.

## Option 2: Cloudflare Pages (custom domain ready)
Connect the repo in Cloudflare Pages with empty build command and output directory `/`. `_headers` applies strict security headers automatically.

## Before Dodo Payments / Freemius Live Verification
- Confirm all 5 pages (`index.html`, `refund-radar.html`, `declineguard.html`, `docs.html`, `legal.html`) return HTTP 200 over HTTPS.
- Set primary brand name in Dodo (`Ayarlar → İşletme ve Markalar`) to **WooCraft Ops**.
- Replace `mailto:` pre-launch CTAs with live checkout URLs only after Dodo/Freemius KYC + bank verification completes and `Canlı moda kopyala` runs.
