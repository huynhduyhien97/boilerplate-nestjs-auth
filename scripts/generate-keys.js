#!/usr/bin/env node
/**
 * Generate RSA-2048 key pair for RS256 JWT signing.
 * Run: npm run generate:keys
 *
 * Output:
 *   keys/private.pem  → sign JWT (Auth Service only)
 *   keys/public.pem   → verify JWT (any microservice)
 *   keys/private_b64  → base64 for .env JWT_PRIVATE_KEY_BASE64
 *   keys/public_b64   → base64 for .env JWT_PUBLIC_KEY_BASE64
 */

const { generateKeyPairSync } = require('crypto');
const fs = require('fs');
const path = require('path');

const keysDir = path.join(__dirname, '..', 'keys');
if (!fs.existsSync(keysDir)) fs.mkdirSync(keysDir, { recursive: true });

console.log('🔑 Generating RSA-2048 key pair...');

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

// Save PEM files
fs.writeFileSync(path.join(keysDir, 'private.pem'), privateKey);
fs.writeFileSync(path.join(keysDir, 'public.pem'), publicKey);

// Save base64 encoded (for environment variables)
const privateB64 = Buffer.from(privateKey).toString('base64');
const publicB64 = Buffer.from(publicKey).toString('base64');
fs.writeFileSync(path.join(keysDir, 'private_b64.txt'), privateB64);
fs.writeFileSync(path.join(keysDir, 'public_b64.txt'), publicB64);

console.log('✅ Keys generated in ./keys/');
console.log('\nAdd these to your .env:\n');
console.log(`JWT_PRIVATE_KEY_BASE64=${privateB64}`);
console.log(`\nJWT_PUBLIC_KEY_BASE64=${publicB64}`);
console.log('\n⚠️  Add keys/ to .gitignore!');
