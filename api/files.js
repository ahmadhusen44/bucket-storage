// Backend serverless (Vercel Function): menghubungkan aplikasi ke Vercel Blob (cloud object storage).
// GET    /api/files              -> daftar seluruh objek
// POST   /api/files?path=...     -> unggah/ganti objek (body = isi file)
// DELETE /api/files?path=...     -> hapus objek, atau semua objek di bawah path (folder/bucket)
async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}
async function listAll(list, prefix) {
  let cursor, all = [];
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    all.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return all;
}
module.exports = async (req, res) => {
  try {
    const { put, list, del } = await import('@vercel/blob');
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET') {
      const all = await listAll(list);
      return res.status(200).json(all.map(b => ({ pathname: b.pathname, size: b.size, uploadedAt: b.uploadedAt, url: b.url, downloadUrl: b.downloadUrl })));
    }
    const path = url.searchParams.get('path');
    if (!path || path.startsWith('/') || path.includes('..')) return res.status(400).json({ error: 'path tidak valid' });
    if (req.method === 'POST') {
      const body = await readBody(req);
      const b = await put(path, body.length ? body : '.', { access: 'public', addRandomSuffix: false, allowOverwrite: true });
      return res.status(200).json({ url: b.url });
    }
    if (req.method === 'DELETE') {
      const hit = (await listAll(list, path)).filter(b => b.pathname === path || b.pathname.startsWith(path + '/'));
      if (hit.length) await del(hit.map(b => b.url));
      return res.status(200).json({ deleted: hit.length });
    }
    res.status(405).json({ error: 'metode tidak didukung' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
