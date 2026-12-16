const $ = s => document.querySelector(s);
const ALLOWED = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg'];
const SEED = {
  'bucket-akademik': ['Data_Mahasiswa', 'Data_Nilai', 'Kartu_Rencana_Studi', 'Transkrip_Nilai'],
  'bucket-dosen': ['Data_Dosen', 'RPS', 'Materi_Pengajaran'],
  'bucket-materi': ['Slide_Perkuliahan', 'Modul_Praktikum', 'Soal_Latihan'],
  'bucket-administrasi': ['Surat_Masuk', 'Surat_Keluar', 'Laporan_Keuangan'],
  'bucket-arsip': ['Arsip_2025', 'Arsip_2026', 'Arsip_Wisuda']
};
let db, buckets = [], items = [], S = { bucket: null, path: '', q: '' };

/* ---------- penyimpanan (IndexedDB) ---------- */
const openDB = () => new Promise((ok, no) => {
  const r = indexedDB.open('bucket-storage', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('buckets', { keyPath: 'name' });
    r.result.createObjectStore('items', { keyPath: 'key' });
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const st = (n, m) => db.transaction(n, m).objectStore(n);
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const put = (n, v) => req(st(n, 'readwrite').put(v));
async function load() {
  buckets = (await req(st('buckets').getAll())).sort((a, b) => a.created - b.created);
  items = await req(st('items').getAll());
}
const full = (p, n) => p ? p + '/' + n : n;
const mkKey = (b, f) => b + ':' + f;
const folderItem = (b, parent, name) => ({ key: mkKey(b, full(parent, name)), bucket: b, parent, path: full(parent, name), name, type: 'folder', size: 0, created: Date.now() });
async function seed() {
  let done = false;
  try { done = localStorage.getItem('bs-seeded'); } catch (e) {}
  if (done || buckets.length) return;
  let t = Date.now();
  for (const [b, fs] of Object.entries(SEED)) {
    await put('buckets', { name: b, created: t++ });
    for (const f of fs) await put('items', folderItem(b, '', f));
  }
  try { localStorage.setItem('bs-seeded', '1'); } catch (e) {}
}
function removeKeys(keys) {
  return new Promise(ok => {
    const t = db.transaction('items', 'readwrite');
    keys.forEach(k => t.objectStore('items').delete(k));
    t.oncomplete = ok;
  });
}

/* ---------- util ---------- */
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const ext = n => n.includes('.') ? n.split('.').pop().toLowerCase() : '';
const icon = i => i.type === 'folder' ? '📁' : ({ pdf: 'PDF', docx: 'DOC', xlsx: 'XLS', jpg: 'JPG', jpeg: 'JPG' })[ext(i.name)] || 'FILE';
let tt;
function toast(m) { const e = $('#toast'); e.textContent = m; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 4000); }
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

/* ---------- tampilan ---------- */
function render() {
  $('#buckets').innerHTML = buckets.map(b => {
    const n = items.filter(i => i.bucket === b.name && i.type === 'file').length;
    return `<button class="bk ${b.name === S.bucket ? 'on' : ''}" data-b="${esc(b.name)}">${esc(b.name)}<span>${n}</span></button>`;
  }).join('');
  $('#foot').textContent = `Total terpakai: ${fmt(items.reduce((a, i) => a + (i.size || 0), 0))} di ${buckets.length} bucket`;
  const m = $('#main');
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
      : `<b title="${esc(i.name)}">${esc(i.name)}</b>`;
    const size = i.type === 'folder' ? `${here.filter(x => x.parent === i.path).length} item` : fmt(i.size);
    const dl = i.type === 'file' ? `<button class="btn sm" data-dl="${esc(i.key)}">Unduh</button>` : '';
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
    if (!ALLOWED.includes(ext(f.name))) { bad.push(f.name); continue; }
    let name = f.name, n = 2;
    while (items.some(i => i.bucket === S.bucket && i.parent === S.path && i.name === name))
      name = f.name.replace(/(\.[^.]+)$/, ` (${n++})$1`);
    const p = full(S.path, name);
    const it = { key: mkKey(S.bucket, p), bucket: S.bucket, parent: S.path, path: p, name, type: 'file', size: f.size, mime: f.type, blob: f, created: Date.now() };
    await put('items', it); items.push(it); ok++;
  }
  S.q = '';
  toast(bad.length ? `${ok} file terunggah. Format tidak didukung: ${bad.join(', ')} (gunakan PDF, DOCX, XLSX, atau JPG).` : `${ok} file terunggah ke ${S.bucket}/${S.path}`);
  render();
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-b],[data-open],[data-crumb],[data-dl],[data-rm],#newBucket,#newFolder,#upload,#delBucket');
  if (!t) return;
  const d = t.dataset;
  if (d.b) { S.bucket = d.b; S.path = ''; S.q = ''; render(); }
  else if (d.open !== undefined) { S.path = d.open; S.q = ''; render(); }
  else if (d.crumb !== undefined) { S.path = d.crumb; render(); }
  else if (t.id === 'upload') $('#file').click();
  else if (t.id === 'newBucket') {
    const v = await ask('Nama bucket baru', v => !/^[a-z0-9][a-z0-9-]{2,39}$/.test(v) ? 'Gunakan huruf kecil, angka, dan tanda hubung (3–40 karakter).' : buckets.some(b => b.name === v) ? 'Nama bucket sudah dipakai.' : '');
    if (!v) return;
    await put('buckets', { name: v, created: Date.now() }); await load();
    S.bucket = v; S.path = ''; S.q = ''; toast(`Bucket ${v} dibuat`); render();
  }
  else if (t.id === 'newFolder') {
    const v = await ask('Nama folder baru', v => !v ? 'Nama folder wajib diisi.' : /[\/\\]/.test(v) ? 'Nama folder tidak boleh memuat garis miring.' : items.some(i => i.bucket === S.bucket && i.parent === S.path && i.name === v) ? 'Nama sudah dipakai di folder ini.' : '');
    if (!v) return;
    const it = folderItem(S.bucket, S.path, v); await put('items', it); items.push(it);
    toast(`Folder ${v} dibuat`); render();
  }
  else if (t.id === 'delBucket') {
    if (!confirm(`Hapus ${S.bucket} beserta seluruh isinya? Tindakan ini tidak bisa dibatalkan.`)) return;
    await removeKeys(items.filter(i => i.bucket === S.bucket).map(i => i.key));
    await new Promise(ok => { const x = db.transaction('buckets', 'readwrite'); x.objectStore('buckets').delete(S.bucket); x.oncomplete = ok; });
    const gone = S.bucket; await load(); S.bucket = buckets[0] ? buckets[0].name : null; S.path = ''; S.q = '';
    toast(`Bucket ${gone} dihapus`); render();
  }
  else if (d.dl) {
    const it = items.find(i => i.key === d.dl);
    const a = document.createElement('a'); a.href = URL.createObjectURL(it.blob); a.download = it.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  else if (d.rm) {
    const it = items.find(i => i.key === d.rm);
    if (!confirm(it.type === 'folder' ? `Hapus folder ${it.name} beserta isinya?` : `Hapus file ${it.name}?`)) return;
    const keys = items.filter(i => i.bucket === it.bucket && (i.key === it.key || i.path.startsWith(it.path + '/'))).map(i => i.key);
    await removeKeys(keys); items = items.filter(i => !keys.includes(i.key));
    toast(`${it.name} dihapus`); render();
  }
});
document.addEventListener('change', e => { if (e.target.id === 'file') { upload([...e.target.files]); e.target.value = ''; } });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; render(); } });
const main = $('#main');
main.addEventListener('dragover', e => { e.preventDefault(); const d = $('#drop'); if (d) d.classList.add('over'); });
main.addEventListener('dragleave', e => { if (e.target.id === 'drop' || e.target === main) { const d = $('#drop'); if (d) d.classList.remove('over'); } });
main.addEventListener('drop', e => { e.preventDefault(); if (S.bucket) upload([...e.dataTransfer.files]); });

(async () => {
  try { db = await openDB(); await load(); await seed(); await load(); S.bucket = buckets[0] ? buckets[0].name : null; }
  catch (err) { main.innerHTML = '<div class="empty">Penyimpanan browser tidak tersedia. Buka aplikasi di jendela biasa (bukan mode privat).</div>'; return; }
  render();
})();
