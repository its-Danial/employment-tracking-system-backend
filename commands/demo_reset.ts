import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import Tenant from '#models/tenant'
import { PlatformTenantService } from '#services/platform_tenant_service'

/**
 * Wipes a demo company's data and loads fresh sample data, same as "Reset sample data" on the
 * platform page. Refuses real companies.
 *
 * @example node ace demo:reset al-hazam-demo --force
 */
export default class DemoReset extends BaseCommand {
  static commandName = 'demo:reset'
  static description = "Reset a demo company's sample data"
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Subdomain of the demo company' })
  declare subdomain: string

  @flags.boolean({ description: 'Skip the confirmation prompt' })
  declare force: boolean

  async run() {
    const tenant = await Tenant.findBy('subdomain', this.subdomain)
    if (!tenant?.isDemo) {
      this.logger.error(`"${this.subdomain}" isn't a demo company, nothing was changed.`)
      this.exitCode = 1
      return
    }
    if (!this.force && !(await this.prompt.confirm(`Reset all data of ${tenant.name}?`))) return

    const service = await this.app.container.make(PlatformTenantService)
    await service.resetSampleData(tenant.uuid)
    this.logger.success(`Sample data loaded for ${tenant.name}`)
  }
}
