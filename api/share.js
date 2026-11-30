const crypto = require('crypto');
const { withClient, ensureSchema } = require('../lib/db');

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}

function genToken() {
  return crypto.randomBytes(18).toString('base64url');
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET' && req.query.token) {
      const token = String(req.query.token);
      const result = await withClient(async (client) => {
        await ensureSchema(client);
        const r = await client.query(
          `SELECT s.id, s.name, s.address, s.crew, sl.revoked
           FROM share_links sl JOIN sites s ON s.id = sl.site_id
           WHERE sl.token = $1`,
          [token]
        );
        return r.rows[0] || null;
      });
      if (!result || result.revoked) {
        return res.status(404).json({ error: 'Link not found or revoked' });
      }
      const { revoked, ...site } = result;
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ site });
    }
    if (req.method === 'GET' && req.query.siteId) {
      const siteId = String(req.query.siteId);
      const rows = await withClient(async (client) => {
        await ensureSchema(client);
        const r = await client.query(
          'SELECT token, created_at, revoked FROM share_links WHERE site_id = $1 ORDER BY created_at DESC',
          [siteId]
        );
        return r.rows;
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ links: rows });
    }
    if (req.method === 'POST') {
      const body = readBody(req);
      const siteId = body.siteId;
      if (!siteId) return res.status(400).json({ error: 'siteId required' });
      const token = genToken();
      await withClient(async (client) => {
        await ensureSchema(client);
        await client.query('INSERT INTO share_links (token, site_id) VALUES ($1,$2)', [token, siteId]);
      });
      return res.status(200).json({ token });
    }
    if (req.method === 'PATCH') {
      const body = readBody(req);
      const { token, revoked } = body;
      if (!token) return res.status(400).json({ error: 'token required' });
      await withClient(async (client) => {
        await ensureSchema(client);
        await client.query('UPDATE share_links SET revoked = $2 WHERE token = $1', [token, !!revoked]);
      });
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST, PATCH');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.code === 'NO_DB_URL' ? 'Database not configured' : 'Server error' });
  }
};
