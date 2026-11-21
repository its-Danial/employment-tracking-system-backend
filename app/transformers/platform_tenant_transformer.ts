import { BaseTransformer } from '@adonisjs/core/transformers'
import type TenantModel from '#models/tenant'
import type { PlatformTenant } from '#shared/platform'
import TenantTransformer from '#transformers/tenant_transformer'

export default class PlatformTenantTransformer extends BaseTransformer<TenantModel> {
  toObject(): PlatformTenant {
    return {
      ...new TenantTransformer(this.resource).toObject(),
      uuid: this.resource.uuid,
      // Only present when loaded through PlatformTenantService.listTenants()
      userCount: Number(this.resource.$extras.user_count ?? 0),
      createdAt: this.resource.createdAt.toISO()!,
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }
}
