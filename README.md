# Bucket Storage (UAS Cloud Computing)

Struktur:
- `public/` : frontend (index.html, style.css, app.js). Data disimpan di IndexedDB browser.
- `server.js` + `package.json` : backend web server (Express) untuk hosting di VPS/Node.
- `vercel.json` : konfigurasi deploy Vercel (output directory `public`).

Jalankan lokal: `npm install && npm start` lalu buka http://localhost:3000

Deploy:
- Vercel: impor repo/folder, framework "Other", output directory `public`.
- Cloudflare Pages: build command kosong, output directory `public`.
- VPS (Sumopod/Compute Engine/ECS): unggah folder, `npm install`, `npm start` (atau PM2 + Nginx reverse proxy ke port 3000).
