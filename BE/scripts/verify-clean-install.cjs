// Creates and drops only a unique disposable database; never recreates PlotFarmDB.
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { sql, dbConfig } = require('../src/config/db');

async function main() {
  if (!process.argv.includes('--with-db')) throw new Error('Use --with-db to create a disposable QA database.');
  const database = `PlotFarmQAInstall_${Date.now()}`;
  if (!/^PlotFarmQAInstall_\d+$/.test(database)) throw new Error('Unsafe database name');
  const master = await new sql.ConnectionPool({ ...dbConfig, database: 'master' }).connect();
  let target, server, created = false;
  try {
    await master.request().query(`CREATE DATABASE [${database}] COLLATE Vietnamese_CI_AS`);
    created = true;
    target = await new sql.ConnectionPool({ ...dbConfig, database }).connect();
    for (const filename of ['schema.sql', 'seed.sql', 'migrations/20261023_feature_compat.sql', 'migrations/20261110_support_images.sql']) {
      const source = await fs.readFile(path.join(__dirname, '../..', filename), 'utf8');
      for (const rawBatch of source.split(/^GO\s*$/gim)) {
        const batch = rawBatch.replace(/USE\s+PlotFarmDB\s*;/gi, '').trim();
        if (!batch || /CREATE DATABASE/i.test(batch)) continue;
        await target.request().query(batch);
      }
      console.log(`PASS fresh database: ${filename}`);
    }
    await target.close(); target = null;
    const port = await new Promise((resolve, reject) => {
      const probe = net.createServer(); probe.on('error', reject);
      probe.listen(0, '127.0.0.1', () => { const value = probe.address().port; probe.close(() => resolve(value)); });
    });
    const env = { ...process.env, NODE_ENV: 'test', DB_NAME: database, PORT: String(port), PAYMENT_MODE: 'demo', JWT_SECRET: randomBytes(48).toString('hex'), PLOTFARM_API_URL: `http://127.0.0.1:${port}/api` };
    server = spawn(process.execPath, ['src/server.js'], { cwd: path.join(__dirname, '..'), env, windowsHide: true, stdio: 'ignore' });
    let ready = false;
    for (let attempt = 0; attempt < 80; attempt++) {
      try { const result = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) }); if (result.ok) { ready = true; break; } } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!ready) throw new Error('Isolated backend startup failed');
    const seedLogin = await fetch(`${env.PLOTFARM_API_URL}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin.test@plotfarm.vn', password: 'Admin123!' }) });
    assert.equal(seedLogin.status, 200, 'Fresh seed admin must be able to sign in');
    const upgraded = await master.request().query(`SELECT mat_khau FROM [${database}].dbo.NguoiDung WHERE email='admin.test@plotfarm.vn'`);
    assert.ok(upgraded.recordset[0].mat_khau.startsWith('$2'), 'Legacy seed password must be upgraded to bcrypt');
    console.log('PASS fresh seed login and legacy password upgrade');
    await new Promise((resolve, reject) => {
      const smoke = spawn(process.execPath, ['scripts/demo-smoke.cjs', '--with-db'], { cwd: path.join(__dirname, '..'), env, windowsHide: true, stdio: 'inherit' });
      smoke.on('error', reject);
      smoke.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`Fresh-install integration failed (${code})`)));
    });
    console.log('PASS clean database bootstrap and complete API workflow');
  } finally {
    if (server && server.exitCode === null) {
      await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
    }
    if (target) await target.close();
    if (created) await master.request().query(`ALTER DATABASE [${database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${database}]`);
    await master.close(); await sql.close();
    console.log(`Removed disposable database ${database}`);
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
