const { withClient, ensureSchema } = require('../lib/db');

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}

const SELECT_FIELDS = `cr.id, cr.site_id as "siteId", s.name as "siteName", cr.requester_name as "requesterName",
                        cr.message, cr.photo_data as "photoData", cr.status, cr.created_at as "createdAt"`;

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const siteId = req.query.siteId ? String(req.query.siteId) : null;
      const rows = await withClient(async (client) => {
        await ensureSchema(client);
        const r = siteId
          ? await client.query(
              `SELECT ${SELECT_FIELDS} FROM change_requests cr JOIN sites s ON s.id = cr.site_id
               WHERE cr.site_id = $1 ORDER BY cr.created_at DESC`,
              [siteId]
            )
          : await client.query(
              `SELECT ${SELECT_FIELDS} FROM change_requests cr JOIN sites s ON s.id = cr.site_id
               ORDER BY cr.created_at DESC`
            );
        return r.rows;
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ requests: rows });
    }
    if (req.method === 'POST') {
      const body = readBody(req);
      const { token, requesterName, message, photoData } = body;
      if (!token || !requesterName || !message) {
        return res.status(400).json({ error: 'token, requesterName and message are required' });
      }
      if (photoData && photoData.length > 6000000) {
        return res.status(413).json({ error: 'Photo too large' });
      }
      const row = await withClient(async (client) => {
        await ensureSchema(client);
        const linkRes = await client.query(
          'SELECT site_id FROM share_links WHERE token = $1 AND revoked = false',
          [token]
        );
        if (!linkRes.rows[0]) {
          const e = new Error('Invalid or revoked link');
          e.code = 'BAD_TOKEN';
          throw e;
        }
        const siteId = linkRes.rows[0].site_id;
        const r = await client.query(
          `INSERT INTO change_requests (site_id, requester_name, message, photo_data, status)
           VALUES ($1,$2,$3,$4,'open') RETURNING id, created_at as "createdAt"`,
          [siteId, String(requesterName).slice(0, 200), String(message).slice(0, 4000), photoData || null]
        );
        return r.rows[0];
      });
      return res.status(200).json({ ok: true, id: row.id, createdAt: row.createdAt });
    }
    if (req.method === 'PATCH') {
      const body = readBody(req);
      const { id, status } = body;
      if (!id || !['open', 'resolved'].includes(status)) {
        return res.status(400).json({ error: 'id and valid status required' });
      }
      await withClient(async (client) => {
        await ensureSchema(client);
        await client.query('UPDATE change_requests SET status = $2 WHERE id = $1', [id, status]);
      });
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST, PATCH');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    if (err.code === 'BAD_TOKEN') return res.status(404).json({ error: 'Invalid or revoked link' });
    console.error(err);
    return res.status(500).json({ error: err.code === 'NO_DB_URL' ? 'Database not configured' : 'Server error' });
  }
};
