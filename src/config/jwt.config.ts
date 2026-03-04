import { registerAs } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';

function readKeyFile(filename: string): string {
  const keyPath = path.join(process.cwd(), 'keys', filename);
  if (!fs.existsSync(keyPath)) {
    throw new Error(
      `RSA key file not found: ${keyPath}\n` +
      `Run: npm run generate:keys`,
    );
  }
  return fs.readFileSync(keyPath, 'utf-8');
}

export default registerAs('jwt', () => ({
  privateKey: readKeyFile('private.pem'),
  publicKey: readKeyFile('public.pem'),
  accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  maxDevicesPerUser: parseInt(process.env.MAX_DEVICES_PER_USER || '5', 10),
  internalApiKey: process.env.INTERNAL_API_KEY || 'change-this-internal-key',
}));
