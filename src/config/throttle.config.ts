import { registerAs } from '@nestjs/config';

export default registerAs('throttle', () => ({
  // Short: max 5 req / 1s  (chống burst)
  shortTtl: parseInt(process.env.THROTTLE_SHORT_TTL || '1000', 10),
  shortLimit: parseInt(process.env.THROTTLE_SHORT_LIMIT || '5', 10),

  // Medium: max 30 req / 10s
  mediumTtl: parseInt(process.env.THROTTLE_MEDIUM_TTL || '10000', 10),
  mediumLimit: parseInt(process.env.THROTTLE_MEDIUM_LIMIT || '30', 10),

  // Long: max 150 req / 60s
  longTtl: parseInt(process.env.THROTTLE_LONG_TTL || '60000', 10),
  longLimit: parseInt(process.env.THROTTLE_LONG_LIMIT || '150', 10),
}));
