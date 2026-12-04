const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const jwt = require('jsonwebtoken');
const dbPath = require.resolve('../src/config/db');
let account = { vai_tro: 'khach_hang', trang_thai: 'hoat_dong' };
let dbUnavailable = false;
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  sql: { Int: 'Int' }, getPool: async () => {
    if (dbUnavailable) throw new Error('offline');
    return { request: () => ({ input() { return this; }, query: async () => ({ recordset: account ? [account] : [] }) }) };
  },
} };
const { authenticate } = require('../src/middleware/authMiddleware');
const { jwtSecret } = require('../src/config/security');
const invoke = async (token) => {
  const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  let next = false;
  await authenticate({ headers: { authorization: token ? `Bearer ${token}` : '' } }, response, () => { next = true; });
  return { ...response, next };
};
test('authentication rejects missing, malformed, expired, foreign-signed and invalid-claim tokens', async () => {
  const tokens = [null, 'not-a-token', jwt.sign({ sub: 1, role: 'khach_hang' }, jwtSecret, { expiresIn: -1 }),
    jwt.sign({ sub: 1, role: 'quan_tri' }, 'foreign-secret'), jwt.sign({ sub: -1, role: 'quan_tri' }, jwtSecret)];
  for (const token of tokens) { const result = await invoke(token); assert.equal(result.statusCode, 401); assert.equal(result.next, false); }
});
test('locked, deleted and changed-role accounts invalidate otherwise valid tokens', async () => {
  const token = jwt.sign({ sub: 1, role: 'khach_hang' }, jwtSecret);
  for (const value of [null, { vai_tro: 'khach_hang', trang_thai: 'bi_khoa' }, { vai_tro: 'quan_tri', trang_thai: 'hoat_dong' }]) {
    account = value;
    assert.equal((await invoke(token)).statusCode, 401);
  }
  account = { vai_tro: 'khach_hang', trang_thai: 'hoat_dong' };
  assert.equal((await invoke(token)).next, true);
});
test('database outages fail closed without claiming the token is expired', async () => {
  dbUnavailable = true;
  const result = await invoke(jwt.sign({ sub: 1, role: 'khach_hang' }, jwtSecret));
  assert.equal(result.statusCode, 503); assert.equal(result.next, false);
  dbUnavailable = false;
});
test('production refuses insecure secrets and demo payments; configured manual mode starts', () => {
  const run = (overrides) => spawnSync(process.execPath, ['-e', "require('./src/config/security')"], {
    cwd: require('node:path').join(__dirname, '..'), encoding: 'utf8', env: {
      ...process.env, NODE_ENV: 'production', JWT_SECRET: 'qa-only-'.repeat(8), PAYMENT_MODE: 'manual',
      PAYMENT_BANK_ID: 'QA', PAYMENT_BANK_NAME: 'QA', PAYMENT_ACCOUNT_NO: '123', PAYMENT_ACCOUNT_NAME: 'QA', ...overrides,
    },
  });
  assert.notEqual(run({ JWT_SECRET: '' }).status, 0);
  assert.notEqual(run({ JWT_SECRET: 'replace-with-a-long-random-secret' }).status, 0);
  assert.notEqual(run({ PAYMENT_MODE: 'demo' }).status, 0);
  assert.notEqual(run({ PAYMENT_ACCOUNT_NO: '' }).status, 0);
  assert.equal(run({}).status, 0);
});
test('manual payment confirmation is blocked before opening a database transaction', () => {
  const child = spawnSync(process.execPath, ['-e', `
    process.env.PAYMENT_MODE='manual';
    const {confirmPayment}=require('./src/controllers/rentalController');
    const response={status(code){if(code!==403) throw new Error('wrong status');return this},json(body){if(body.success!==false)throw new Error('wrong response')}};
    confirmPayment({body:{},params:{id:'1'},user:{sub:1}},response).catch(()=>process.exitCode=1);
  `], { cwd: require('node:path').join(__dirname, '..'), encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test' } });
  assert.equal(child.status, 0, child.stderr);
});
test('authentication throttle blocks excess requests and expires its window', () => {
  const { createAuthRateLimit } = require('../src/middleware/authRateLimit');
  let now = 0, calls = 0;
  const throttle = createAuthRateLimit({ limit: 2, windowMs: 1000, now: () => now });
  const response = { status(code) { this.code = code; return this; }, set(name, value) { this[name] = value; }, json() {} };
  throttle({ ip: 'qa-1' }, response, () => calls++);
  throttle({ ip: 'qa-1' }, response, () => calls++);
  throttle({ ip: 'qa-1' }, response, () => calls++);
  assert.equal(calls, 2); assert.equal(response.code, 429); assert.equal(response['Retry-After'], '1');
  throttle({ ip: 'qa-2' }, response, () => calls++);
  assert.equal(calls, 3);
  now = 1001;
  throttle({ ip: 'qa-1' }, response, () => calls++);
  assert.equal(calls, 4);
});
