import app from '@adonisjs/core/services/app'
import { defineConfig, services } from '@adonisjs/drive'
import env from '#start/env'

/**
 * File storage. App code only talks to `drive.use()`, so switching from the local disk to a
 * cloud bucket is a config change (DRIVE_DISK), not a code change.
 *
 * Files are private and encrypted by DocumentService before they're written (passport scans
 * etc.), on every disk. They're only readable through the API, after a permission check.
 */
const driveConfig = defineConfig({
  default: env.get('DRIVE_DISK'),

  services: {
    /**
     * Local disk (development, single server). Files live in ./storage
     */
    fs: services.fs({
      location: app.makePath('storage'),
      // Never served straight from disk: files are encrypted and only leave through
      // DocumentService.read(), behind login and permission checks
      serveFiles: false,
      visibility: 'private',
      appUrl: env.get('APP_URL'),
    }),

    /**
     * Production, e.g. Cloudflare R2 (10 GB free, no download fees). Any S3 compatible
     * bucket works the same way. Requires `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`.
     *
     * s3: services.s3({
     *   credentials: {
     *     accessKeyId: env.get('S3_ACCESS_KEY_ID'),
     *     secretAccessKey: env.get('S3_SECRET_ACCESS_KEY'),
     *   },
     *   region: 'auto',
     *   endpoint: env.get('S3_ENDPOINT'),
     *   bucket: env.get('S3_BUCKET'),
     *   visibility: 'private',
     * }),
     */
  },
})

export default driveConfig

declare module '@adonisjs/drive/types' {
  export interface DriveDisks extends InferDriveDisks<typeof driveConfig> {}
}
