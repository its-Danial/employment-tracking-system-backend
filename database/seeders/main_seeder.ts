import { BaseSeeder } from '@adonisjs/lucid/seeders'
import { TenantFactory } from '#database/factories/tenant_factory'
import { createSampleStaff, fillWithSampleData } from '#database/sample_data'
import { RoleService } from '#services/role_service'

/**
 * Local/testing demo data. Every user's password is `Password@123`.
 *
 * Open the frontend on the tenant subdomain, e.g. http://al-hazam.localhost:5173
 * and log in as `admin@al-hazam.test`, `manager@...`, `data-entry@...` or `viewer@...`.
 */
const SEED_TENANTS = [
  {
    tenant: {
      name: 'Al-Hazam (Demo)',
      subdomain: 'al-hazam',
      companyWebsite: 'https://al-hazam.com',
      contactEmail: 'info@al-hazam.test',
      contactPhone: '+92 51 2345678',
      tagline: 'Overseas Employment Promoters',
      description:
        'Licensed overseas employment promoters placing skilled Pakistani workers with employers across the Gulf.',
    },
    candidates: 150,
  },
  // Second tenant to verify data isolation between companies
  {
    tenant: {
      name: 'Demo Recruiters',
      subdomain: 'demo',
      companyWebsite: null,
      contactEmail: 'info@demo.test',
      // A company can pick its own brand colour, the whole app follows it
      color: '#1d3f8f',
      tagline: 'Manpower recruitment',
    },
    candidates: 25,
  },
]

export default class MainSeeder extends BaseSeeder {
  static environment = ['development', 'testing']

  async run() {
    for (const { tenant: details, candidates } of SEED_TENANTS) {
      const tenant = await TenantFactory.merge({ ...details, isDemo: true }).create()
      const roles = await new RoleService().createDefaultRoles(tenant.uuid)
      const staff = await createSampleStaff(tenant, roles)
      await fillWithSampleData(
        tenant,
        staff.filter((user) => user.isActive && user.roleUuid),
        { candidateCount: candidates }
      )
    }
  }
}
