import { defineConfig, drivers } from '@adonisjs/core/encryption'
import env from '#start/env'

/**
 * Used for encrypting data and signing values. AES-256-GCM is authenticated encryption,
 * the recommended driver for new apps (`legacy` only exists to read v6-encrypted data).
 */
export default defineConfig({
  default: 'app',
  list: {
    app: drivers.aes256gcm({ id: 'app', keys: [env.get('APP_KEY')] }),
  },
})
