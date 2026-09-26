import { defineConfig } from 'drizzle-kit';
import { getEnv } from './src/config/env';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema',
  out: './src/db/migrations',
  casing: 'snake_case',
  dbCredentials: { url: getEnv().DATABASE_URL },
});
