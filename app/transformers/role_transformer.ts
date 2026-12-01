import { BaseTransformer } from '@adonisjs/core/transformers'
import type RoleModel from '#models/role'
import type { Role } from '#shared/entities'
import { describeRole } from '#utils/role_description'

export default class RoleTransformer extends BaseTransformer<RoleModel> {
  toObject(): Role {
    return {
      uuid: this.resource.uuid,
      name: this.resource.name,
      description: describeRole(this.resource.permissions),
      permissions: this.resource.permissions,
      isSystem: this.resource.isSystem,
      createdAt: this.resource.createdAt.toISO()!,
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }
}
