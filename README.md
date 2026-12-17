# Bucket Storage (UAS Cloud Computing)

Penyimpanan berbasis cloud: file disimpan di **Vercel Blob**, diakses lewat API serverless.

Struktur:
- `public/` : frontend (index.html, style.css, app.js).
- `api/files.js` : backend serverless (GET daftar, POST unggah, DELETE hapus) ke Vercel Blob.
- `vercel.json`, `package.json` : konfigurasi deploy dan dependensi (@vercel/blob).
- `server.js` : server Express untuk menyajikan frontend secara lokal (fitur penyimpanan cloud memerlukan Vercel).

Deploy (Vercel):
1. Push ke GitHub, impor di Vercel (Framework: Other).
2. Dashboard Vercel > Storage > Create > Blob > akses Public > hubungkan ke project.
3. Redeploy agar variabel lingkungan BLOB terbaca.

Batas: ukuran file maks 4 MB per unggahan (batas body Vercel Function).
