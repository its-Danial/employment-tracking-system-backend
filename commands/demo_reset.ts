import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'

/**
 * Wipes the demo environment and loads the sample companies, candidates and payments again.
 * Refuses to run unless DEMO_MODE=true, so it can never touch a database with real data.
 *
 * @example node ace demo:reset --force
 */
export default class DemoReset extends BaseCommand {
  static commandName = 'demo:reset'
  static description = 'Wipe the demo database and load sample data (DEMO_MODE only)'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: 'Skip the confirmation prompt' })
  declare force: boolean

  async run() {
    if (!env.get('DEMO_MODE')) {
      this.logger.error('DEMO_MODE is not set. This command only runs in the demo environment.')
      this.exitCode = 1
      return
    }
    if (!this.force && !(await this.prompt.confirm('Delete everything and load demo data?'))) {
      return
    }

    await this.kernel.exec('migration:fresh', ['--force'])
    // The seeder only runs in development and test on its own, demo mode calls it directly
    const { default: MainSeeder } = await import('#database/seeders/main_seeder')
    await new MainSeeder(db.connection()).run()
    this.logger.success('Demo data loaded. Every login uses the password Password@123')
  }
}
