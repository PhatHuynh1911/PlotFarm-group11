const { randomBytes } = require('node:crypto');

const production = process.env.NODE_ENV === 'production';
const configuredSecret = process.env.JWT_SECRET || '';
if (production && (configuredSecret.length < 32 || /replace-with|plotfarm_jwt_secret_key_2026/i.test(configuredSecret))) {
    throw new Error('Production requires a unique JWT_SECRET of at least 32 characters.');
}
// Development without configuration uses a process-local random key, never a public fallback.
const jwtSecret = configuredSecret || randomBytes(48).toString('hex');
const paymentMode = process.env.PAYMENT_MODE || (production ? 'manual' : 'demo');
if (!['demo', 'manual'].includes(paymentMode) || (production && paymentMode === 'demo')) {
    throw new Error('PAYMENT_MODE must be manual in production; demo is for local testing only.');
}
if (production && !['PAYMENT_BANK_ID', 'PAYMENT_BANK_NAME', 'PAYMENT_ACCOUNT_NO', 'PAYMENT_ACCOUNT_NAME'].every((key) => process.env[key]?.trim())) {
    throw new Error('Production requires configured bank and account details before generating payment QR codes.');
}
module.exports = { jwtSecret, paymentMode, production };
