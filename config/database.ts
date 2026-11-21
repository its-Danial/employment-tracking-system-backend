import { defineConfig } from '@adonisjs/lucid'
import env from '#start/env'

const dbConfig = defineConfig({
  connection: 'postgres',
  connections: {
    postgres: {
      client: 'pg',
      connection: {
        host: env.get('DB_HOST'),
        port: env.get('DB_PORT'),
        user: env.get('DB_USER'),
        password: env.get('DB_PASSWORD'),
        database: env.get('DB_DATABASE'),
        ssl: env.get('DB_SSL') ? { rejectUnauthorized: true } : false,
      },
      migrations: {
        naturalSort: true,
        paths: ['database/migrations'],
      },
      // Models declare their own columns (app/models), so the generated schema classes are unused
      schemaGeneration: { enabled: false },
    },
  },
})

export default dbConfig
