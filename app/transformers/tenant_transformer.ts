import { BaseTransformer } from '@adonisjs/core/transformers'
import type TenantModel from '#models/tenant'
import type { Tenant } from '#shared/entities'

/**
 * Public company profile, returned before login, so it must not contain anything private
 */
export default class TenantTransformer extends BaseTransformer<TenantModel> {
  toObject(): Tenant {
    return {
      name: this.resource.name,
      subdomain: this.resource.subdomain,
      companyWebsite: this.resource.companyWebsite,
      contactEmail: this.resource.contactEmail,
      contactPhone: this.resource.contactPhone,
      address: this.resource.address,
      isActive: this.resource.isActive,
      isDemo: this.resource.isDemo,
      color: this.resource.color,
      logoUrl: this.resource.logoUrl,
      tagline: this.resource.tagline,
      description: this.resource.description,
    }
  }
}
