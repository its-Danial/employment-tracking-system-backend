/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/
import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  // Encrypts passports, CNICs and documents (see app/utils/sensitive_data.ts): long and random
  APP_KEY: (name, value) => {
    if (!value || value.length < 32) throw new Error(`${name} must be at least 32 characters long`)
    return value
  },
  HOST: Env.schema.string({ format: 'host' }),
  // Public URL of this API, used to build signed file download links
  APP_URL: Env.schema.string({ format: 'url', tld: false }),
  LOG_LEVEL: Env.schema.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']),

  /*
  |----------------------------------------------------------
  | Variables for configuring database connection
  |----------------------------------------------------------
  */
  DB_HOST: Env.schema.string({ format: 'host' }),
  DB_PORT: Env.schema.number(),
  DB_USER: Env.schema.string(),
  DB_PASSWORD: Env.schema.string.optional(),
  DB_DATABASE: Env.schema.string(),
  DB_SSL: Env.schema.boolean.optional(), // Required by hosted Postgres (Neon, Supabase, etc.)

  /*
  |----------------------------------------------------------
  | Comma separated frontend origins allowed in production, supports `https://*.example.com`
  |----------------------------------------------------------
  */
  CORS_ALLOWED_ORIGINS: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring the limiter package
  |----------------------------------------------------------
  */
  LIMITER_STORE: Env.schema.enum(['database', 'memory'] as const),

  /*
  |----------------------------------------------------------
  | Variables for configuring the drive package
  |----------------------------------------------------------
  */
  DRIVE_DISK: Env.schema.enum(['fs'] as const),

  /*
  |----------------------------------------------------------
  | Key for the platform admin API (creating companies). Leave empty to disable that API.
  | Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
  |----------------------------------------------------------
  */
  // Header value for /health/ready. Leave empty to keep the detailed report closed.
  MONITORING_SECRET: Env.schema.string.optional(),

  PLATFORM_ADMIN_KEY: (name, value) => {
    if (!value) return undefined
    if (value.length < 32) throw new Error(`${name} must be at least 32 characters long`)
    return value
  },

  /*
  |----------------------------------------------------------
  | Mail (SMTP)
  |----------------------------------------------------------
  */
  MAIL_MAILER: Env.schema.enum(['smtp'] as const),
  MAIL_FROM_NAME: Env.schema.string(),
  MAIL_FROM_ADDRESS: Env.schema.string({ format: 'email' }),
  SMTP_HOST: Env.schema.string({ format: 'host' }),
  SMTP_PORT: Env.schema.number(),
  SMTP_USERNAME: Env.schema.string.optional(),
  SMTP_PASSWORD: Env.schema.string.optional(),
  /** Frontend without a company, links in emails add the subdomain, e.g. https://example.com */
  APP_FRONTEND_URL: Env.schema.string({ format: 'url', tld: false }),
})
