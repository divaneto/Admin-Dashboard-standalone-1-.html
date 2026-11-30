const { withClient, ensureSchema } = require('../lib/db');

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const result = await withClient(async (client) => {
        await ensureSchema(client);
        const sites = (await client.query('SELECT id, name, address, crew FROM sites ORDER BY name')).rows;
        const employees = (await client.query('SELECT id, name, email, role, site_id as "siteId", status FROM employees ORDER BY id')).rows;
        return { sites, employees };
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(result);
    }
    if (req.method === 'PUT') {
      const body = readBody(req);
      const sites = Array.isArray(body.sites) ? body.sites : [];
      const employees = Array.isArray(body.employees) ? body.employees : [];
      await withClient(async (client) => {
        await ensureSchema(client);
        await client.query('BEGIN');
        try {
          await client.query('DELETE FROM employees');
          await client.query('DELETE FROM sites');
          for (const s of sites) {
            await client.query(
              'INSERT INTO sites (id, name, address, crew) VALUES ($1,$2,$3,$4)',
              [s.id, s.name, s.address || '', s.crew || '']
            );
          }
          for (const e of employees) {
            await client.query(
              'INSERT INTO employees (id, name, email, role, site_id, status) VALUES ($1,$2,$3,$4,$5,$6)',
              [e.id, e.name, e.email || '', e.role || '', e.siteId || null, e.status || '']
            );
          }
          await client.query(
            "SELECT setval(pg_get_serial_sequence('employees','id'), GREATEST((SELECT COALESCE(MAX(id),0) FROM employees), 1))"
          );
          await client.query('COMMIT');
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        }
      });
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.code === 'NO_DB_URL' ? 'Database not configured' : 'Server error' });
  }
};
