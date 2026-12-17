const $ = s => document.querySelector(s);
const ALLOWED = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg'];
const MAX = 4 * 1024 * 1024; // batas body request Vercel Function (4,5 MB)
const SEED = {
  'bucket-akademik': ['Data_Mahasiswa', 'Data_Nilai', 'Kartu_Rencana_Studi', 'Transkrip_Nilai'],
  'bucket-dosen': ['Data_Dosen', 'RPS', 'Materi_Pengajaran'],
  'bucket-materi': ['Slide_Perkuliahan', 'Modul_Praktikum', 'Soal_Latihan'],
  'bucket-administrasi': ['Surat_Masuk', 'Surat_Keluar', 'Laporan_Keuangan'],
  'bucket-arsip': ['Arsip_2025', 'Arsip_2026', 'Arsip_Wisuda']
};
const ORDER = Object.keys(SEED);
let raw = [], buckets = [], items = [], S = { bucket: null, path: '', q: '' };

/* ---------- komunikasi ke backend (Vercel Blob) ---------- */
async function api(method, path, body, type) {
  const r = await fetch('/api/files' + (path ? '?path=' + encodeURIComponent(path) : ''), { method, body, headers: type ? { 'Content-Type': type } : {} });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Server error ' + r.status);
  return j;
}
const full = (p, n) => p ? p + '/' + n : n;
function build() {
  const bs = new Map(), fs = new Map(), files = [];
  for (const b of raw) {
    const p = b.pathname.split('/');
    if (p[0] === '_meta') continue;
    const t = Date.parse(b.uploadedAt);
    if (!bs.has(p[0]) || bs.get(p[0]) > t) bs.set(p[0], t);
    for (let i = 1; i < p.length - 1; i++) {
      const path = p.slice(1, i + 1).join('/');
      if (!fs.has(p[0] + ':' + path)) fs.set(p[0] + ':' + path, { key: p[0] + ':' + path + '/', bucket: p[0], parent: p.slice(1, i).join('/'), path, name: p[i], type: 'folder', size: 0, created: t });
    }
    const name = p[p.length - 1];
    if (p.length > 1 && name !== '.keep' && name !== '.bucket')
      files.push({ key: b.pathname, bucket: p[0], parent: p.slice(1, -1).join('/'), path: p.slice(1).join('/'), name, type: 'file', size: b.size, created: t, url: b.url, downloadUrl: b.downloadUrl });
  }
  const rank = ([n, t]) => ORDER.includes(n) ? ORDER.indexOf(n) : 100 + t / 1e11;
  buckets = [...bs.entries()].sort((a, b) => rank(a) - rank(b)).map(([name, created]) => ({ name, created }));
  items = [...fs.values(), ...files];
}
async function load() { raw = await api('GET'); build(); }
async function seed() {
  if (raw.some(b => b.pathname === '_meta/seeded.txt')) return;
  toast('Menyiapkan bucket awal di cloud...');
  const jobs = [];
  for (const [b, fs] of Object.entries(SEED)) {
    jobs.push(api('POST', b + '/.bucket'));
    fs.forEach(f => jobs.push(api('POST', `${b}/${f}/.keep`)));
  }
  await Promise.all(jobs); await api('POST', '_meta/seeded.txt'); await load();
}

/* ---------- util ---------- */
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const ext = n => n.includes('.') ? n.split('.').pop().toLowerCase() : '';
const icon = i => i.type === 'folder' ? '📁' : ({ pdf: 'PDF', docx: 'DOC', xlsx: 'XLS', jpg: 'JPG', jpeg: 'JPG' })[ext(i.name)] || 'FILE';
let tt;
function toast(m, keep) { const e = $('#toast'); e.textContent = m; e.hidden = false; clearTimeout(tt); if (!keep) tt = setTimeout(() => e.hidden = true, 4500); }
function ask(title, check) {
  return new Promise(res => {
    const d = $('#dlg'), i = $('#dlgIn'), er = $('#dlgErr');
    $('#dlgTitle').textContent = title; i.value = ''; er.textContent = '';
    d.onclose = () => res(null);
    $('#dlgCancel').onclick = () => d.close();
    $('#dlgForm').onsubmit = ev => {
      ev.preventDefault();
      const v = i.value.trim(), m = check(v);
      if (m) { er.textContent = m; return; }
      d.onclose = null; d.close(); res(v);
    };
    d.showModal(); i.focus();
  });
}
async function run(fn) { try { await fn(); } catch (e) { toast('Gagal: ' + e.message); } }

/* ---------- tampilan ---------- */
function render() {
  $('#buckets').innerHTML = buckets.map(b => {
    const n = items.filter(i => i.bucket === b.name && i.type === 'file').length;
    return `<button class="bk ${b.name === S.bucket ? 'on' : ''}" data-b="${esc(b.name)}">${esc(b.name)}<span>${n}</span></button>`;
  }).join('');
  $('#foot').textContent = `Total terpakai: ${fmt(items.reduce((a, i) => a + (i.size || 0), 0))} di ${buckets.length} bucket`;
  const m = $('#main');
  if (!S.bucket || !buckets.some(b => b.name === S.bucket)) S.bucket = buckets[0] ? buckets[0].name : null;
  if (!S.bucket) { m.innerHTML = '<div class="empty">Belum ada bucket. Klik Buat bucket untuk memulai.</div>'; return; }

  const q = S.q.trim().toLowerCase();
  const here = items.filter(i => i.bucket === S.bucket);
  const rows = (q ? here.filter(i => i.name.toLowerCase().includes(q)) : here.filter(i => i.parent === S.path))
    .sort((a, b) => (a.type === b.type ? 0 : a.type === 'folder' ? -1 : 1) || a.name.localeCompare(b.name));
  const loc = S.bucket + '/' + (S.path ? S.path + '/' : '');

  let acc = '';
  const crumb = q
    ? `${rows.length} hasil untuk "${esc(S.q.trim())}" di ${esc(S.bucket)}`
    : `<button class="lnk" data-crumb="">${esc(S.bucket)}</button>` + (S.path ? S.path.split('/') : []).map(p => {
        acc = full(acc, p);
        return ` / <button class="lnk" data-crumb="${esc(acc)}">${esc(p)}</button>`;
      }).join('');

  const list = rows.length ? rows.map(i => {
    const sub = q ? `di ${esc(i.parent || 'root')}` : '';
    const nm = i.type === 'folder'
      ? `<button class="lnk" data-open="${esc(i.path)}"><b>${esc(i.name)}</b></button>`
      : `<a class="lnk" href="${esc(i.url)}" target="_blank" rel="noopener"><b title="${esc(i.name)}">${esc(i.name)}</b></a>`;
    const size = i.type === 'folder' ? `${here.filter(x => x.parent === i.path).length} item` : fmt(i.size);
    const dl = i.type === 'file' ? `<a class="btn sm" href="${esc(i.downloadUrl)}">Unduh</a>` : '';
    return `<div class="row"><div class="name"><span class="ic">${icon(i)}</span><div>${nm}<small>${sub}</small></div></div>
      <span class="sz">${size}</span><span class="dt">${new Date(i.created).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
      <div class="acts">${dl}<button class="btn sm danger" data-rm="${esc(i.key)}">Hapus</button></div></div>`;
  }).join('') : `<div class="empty">${q ? `Tidak ada file atau folder bernama "${esc(S.q.trim())}" di ${esc(S.bucket)}.` : 'Folder ini kosong. Unggah file atau buat folder baru.'}</div>`;

  const focus = document.activeElement && document.activeElement.id === 'q';
  m.innerHTML = `<div class="top"><h2>${esc(S.bucket)}</h2>
    <input type="search" id="q" placeholder="Cari nama..." aria-label="Cari nama" value="${esc(S.q)}">
    <button class="btn" id="newFolder">Folder baru</button>
    <button class="btn primary" id="upload">Unggah file</button>
    <button class="btn danger" id="delBucket">Hapus bucket</button>
    <input type="file" id="file" multiple hidden accept=".pdf,.docx,.xlsx,.jpg,.jpeg"></div>
    <div class="crumb">${crumb}</div>
    <div class="drop" id="drop">Seret file ke sini untuk mengunggah ke <b>${esc(loc)}</b></div>
    <div class="list">${list}</div>`;
  if (focus) { const e = $('#q'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); }
}

/* ---------- aksi ---------- */
async function upload(files) {
  let ok = 0; const bad = [];
  for (const f of files) {
    if (!ALLOWED.includes(ext(f.name))) { bad.push(f.name + ' (format)'); continue; }
    if (f.size > MAX) { bad.push(f.name + ' (maks 4 MB)'); continue; }
    let name = f.name, n = 2;
    while (items.some(i => i.bucket === S.bucket && i.parent === S.path && i.name === name))
      name = f.name.replace(/(\.[^.]+)$/, ` (${n++})$1`);
    toast(`Mengunggah ${name}...`, true);
    try { await api('POST', `${S.bucket}/${full(S.path, name)}`, f, f.type || 'application/octet-stream'); ok++; }
    catch (e) { bad.push(f.name + ' (' + e.message + ')'); }
  }
  S.q = ''; await load(); render();
  toast(bad.length ? `${ok} file terunggah. Gagal: ${bad.join(', ')}` : `${ok} file terunggah ke ${S.bucket}/${S.path}`);
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-b],[data-open],[data-crumb],[data-rm],#newBucket,#newFolder,#upload,#delBucket');
  if (!t) return;
  const d = t.dataset;
  run(async () => {
    if (d.b) { S.bucket = d.b; S.path = ''; S.q = ''; render(); }
    else if (d.open !== undefined) { S.path = d.open; S.q = ''; render(); }
    else if (d.crumb !== undefined) { S.path = d.crumb; render(); }
    else if (t.id === 'upload') $('#file').click();
    else if (t.id === 'newBucket') {
      const v = await ask('Nama bucket baru', v => !/^[a-z0-9][a-z0-9-]{2,39}$/.test(v) ? 'Gunakan huruf kecil, angka, dan tanda hubung (3–40 karakter).' : buckets.some(b => b.name === v) ? 'Nama bucket sudah dipakai.' : '');
      if (!v) return;
      await api('POST', v + '/.bucket'); await load(); S.bucket = v; S.path = ''; S.q = ''; toast(`Bucket ${v} dibuat`); render();
    }
    else if (t.id === 'newFolder') {
      const v = await ask('Nama folder baru', v => !v ? 'Nama folder wajib diisi.' : /[\/\\]/.test(v) ? 'Nama folder tidak boleh memuat garis miring.' : items.some(i => i.bucket === S.bucket && i.parent === S.path && i.name === v) ? 'Nama sudah dipakai di folder ini.' : '');
      if (!v) return;
      await api('POST', `${S.bucket}/${full(S.path, v)}/.keep`); await load(); toast(`Folder ${v} dibuat`); render();
    }
    else if (t.id === 'delBucket') {
      if (!confirm(`Hapus ${S.bucket} beserta seluruh isinya? Tindakan ini tidak bisa dibatalkan.`)) return;
      const gone = S.bucket; await api('DELETE', gone); await load(); S.bucket = null; S.path = ''; S.q = ''; toast(`Bucket ${gone} dihapus`); render();
    }
    else if (d.rm) {
      const it = items.find(i => i.key === d.rm);
      if (!confirm(it.type === 'folder' ? `Hapus folder ${it.name} beserta isinya?` : `Hapus file ${it.name}?`)) return;
      await api('DELETE', `${it.bucket}/${it.path}`); await load(); toast(`${it.name} dihapus`); render();
    }
  });
});
document.addEventListener('change', e => { if (e.target.id === 'file') { const f = [...e.target.files]; e.target.value = ''; run(() => upload(f)); } });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; render(); } });
const main = $('#main');
main.addEventListener('dragover', e => { e.preventDefault(); const d = $('#drop'); if (d) d.classList.add('over'); });
main.addEventListener('dragleave', e => { if (e.target.id === 'drop' || e.target === main) { const d = $('#drop'); if (d) d.classList.remove('over'); } });
main.addEventListener('drop', e => { e.preventDefault(); if (S.bucket) { const f = [...e.dataTransfer.files]; run(() => upload(f)); } });

(async () => {
  main.innerHTML = '<div class="empty">Memuat data dari cloud storage...</div>';
  try { await load(); await seed(); }
  catch (err) { main.innerHTML = `<div class="empty">Gagal terhubung ke storage: ${esc(err.message)}<br>Pastikan Vercel Blob sudah dihubungkan ke project, lalu deploy ulang.</div>`; return; }
  render();
})();
