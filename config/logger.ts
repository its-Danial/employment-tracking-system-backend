import { defineConfig, syncDestination, targets } from '@adonisjs/core/logger'
import app from '@adonisjs/core/services/app'
import env from '#start/env'

const loggerConfig = defineConfig({
  default: 'app',

  loggers: {
    app: {
      enabled: true,
      name: env.get('APP_NAME', 'ets'),
      level: env.get('LOG_LEVEL'),
      // Development prints in order as code runs. Production writes JSON lines to stdout,
      // where Docker collects them (`docker compose logs`).
      destination: !app.inProduction ? await syncDestination() : undefined,
      transport: {
        targets: targets()
          .pushIf(app.inProduction, targets.file({ destination: 1 }))
          .toArray(),
      },
      // Secrets and personal data must never end up in logs
      redact: {
        paths: [
          'password',
          '*.password',
          'token',
          '*.token',
          'authorization',
          '*.authorization',
          'req.headers.authorization',
          'req.headers["x-platform-key"]',
          'req.headers["x-monitoring-secret"]',
          'passportNumber',
          '*.passportNumber',
          'cnicNumber',
          '*.cnicNumber',
          'phoneNumber',
          '*.phoneNumber',
        ],
        censor: '[redacted]',
      },
    },
  },
})

export default loggerConfig

/**
 * Inferring types for the list of loggers you have configured
 * in your application.
 */
declare module '@adonisjs/core/types' {
  export interface LoggersList extends InferLoggers<typeof loggerConfig> {}
}
