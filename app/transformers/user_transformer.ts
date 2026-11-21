import { BaseTransformer } from '@adonisjs/core/transformers'
import type UserModel from '#models/user'
import type { User } from '#shared/entities'
import RoleTransformer from '#transformers/role_transformer'

/**
 * Never includes the password hash: only the fields listed here are sent.
 * `role` and `permissions` need the `role` relation loaded (the auth middleware loads it).
 */
export default class UserTransformer extends BaseTransformer<UserModel> {
  toObject(): User {
    const { role } = this.resource
    return {
      uuid: this.resource.uuid,
      fullName: this.resource.fullName,
      email: this.resource.email,
      roleUuid: this.resource.roleUuid,
      role: role ? new RoleTransformer(role).toObject() : null,
      permissions: this.resource.permissions,
      isActive: this.resource.isActive,
      createdAt: this.resource.createdAt.toISO()!,
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }
}
