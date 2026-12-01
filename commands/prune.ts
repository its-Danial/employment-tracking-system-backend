import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import db from '@adonisjs/lucid/services/db'

/**
 * Deletes rows that only matter until they expire: emailed links, login sessions and rate limit
 * counters. Runs nightly on the server (see deploy/README.md). The activity log is kept on
 * purpose, it's append-only.
 *
 * @example node ace prune
 */
export default class Prune extends BaseCommand {
  static commandName = 'prune'
  static description = 'Delete expired email links, sessions and rate limit counters'
  static options: CommandOptions = { startApp: true }

  async run() {
    const now = new Date()
    // Raw queries on purpose: this runs outside any company, for every company
    const links = await db.from('user_tokens').where('expires_at', '<', now).delete()
    const sessions = await db.from('auth_access_tokens').where('expires_at', '<', now).delete()
    const limits = await db.from('rate_limits').where('expire', '<', now.getTime()).delete()

    this.logger.info(
      `Deleted ${links} expired links, ${sessions} expired sessions, ${limits} old rate limit counters`
    )
  }
}
