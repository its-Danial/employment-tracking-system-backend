import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { type Infer } from '@vinejs/vine/types'
import Role from '#models/role'
import type Tenant from '#models/tenant'
import User from '#models/user'
import { WILDCARD_PERMISSION } from '#shared/permissions'
import { conflictError, fieldError } from '#utils/errors'
import { type createUserValidator, type updateUserValidator } from '#validators/user_validator'

type NewUser = Infer<typeof createUserValidator>
type UserChanges = Omit<Infer<typeof updateUserValidator>, 'params'>

/**
 * A company's users, for its admins (Team page) and for the platform owner. Every query names
 * the company explicitly: platform requests run outside any company, so the automatic tenant
 * scoping of BaseTenantModel doesn't apply there.
 *
 * Rules: a company always keeps an active admin, nobody can lock out or delete themselves,
 * and users who recorded work are deactivated rather than deleted (their history stays).
 */
export class TeamService {
  async listUsers(tenantUuid: Tenant['uuid']) {
    return User.query()
      .where('tenant_uuid', tenantUuid)
      .preload('role')
      .orderBy('is_active', 'desc')
      .orderBy('full_name')
  }

  async listRoles(tenantUuid: Tenant['uuid']) {
    return Role.query().where('tenant_uuid', tenantUuid).orderBy('created_at')
  }

  async createUser(tenantUuid: Tenant['uuid'], { roleUuid, ...data }: NewUser) {
    await this.assertEmailFree(tenantUuid, data.email)
    if (roleUuid) await this.findRole(tenantUuid, roleUuid)
    const user = await User.create({
      ...data,
      roleUuid,
      tenantUuid,
      isActive: data.isActive ?? true,
    })
    await user.load('role')
    return user
  }

  /**
   * @param actingUserUuid The logged in user making the change, when there is one
   */
  async updateUser(
    tenantUuid: Tenant['uuid'],
    userUuid: User['uuid'],
    changes: UserChanges,
    actingUserUuid?: User['uuid']
  ) {
    return this.inTeamLock(tenantUuid, async (trx) => {
      const user = await this.findUser(tenantUuid, userUuid, trx)
      if (changes.email && changes.email !== user.email) {
        await this.assertEmailFree(tenantUuid, changes.email)
      }
      if (changes.roleUuid) await this.findRole(tenantUuid, changes.roleUuid)

      const losesAccess =
        changes.isActive === false ||
        (changes.roleUuid !== undefined && changes.roleUuid !== user.roleUuid)
      if (losesAccess && user.uuid === actingUserUuid) throw conflictError('E_OWN_ACCOUNT')
      if (losesAccess && (await this.isLastAdmin(user, trx))) throw conflictError('E_LAST_ADMIN')

      user.merge(changes)
      await user.save()
      // A new password or a locked account signs the user out everywhere
      if (changes.password || changes.isActive === false) await this.signOut(user, trx)
      await user.load('role')
      return user
    })
  }

  /** Signs a user out on every device, e.g. when a laptop goes missing */
  async signOutUser(
    tenantUuid: Tenant['uuid'],
    userUuid: User['uuid'],
    actingUserUuid: User['uuid']
  ) {
    if (userUuid === actingUserUuid) throw conflictError('E_OWN_ACCOUNT')
    await this.inTeamLock(tenantUuid, async (trx) => {
      await this.signOut(await this.findUser(tenantUuid, userUuid, trx), trx)
    })
  }

  /** Signs every user of the company out, except the one asking */
  async signOutEveryone(tenantUuid: Tenant['uuid'], actingUserUuid: User['uuid']) {
    await db
      .from('auth_access_tokens')
      .whereIn('tokenable_id', db.from('users').select('uuid').where('tenant_uuid', tenantUuid))
      .whereNot('tokenable_id', actingUserUuid)
      .delete()
  }

  async deleteUser(
    tenantUuid: Tenant['uuid'],
    userUuid: User['uuid'],
    actingUserUuid?: User['uuid']
  ) {
    await this.inTeamLock(tenantUuid, async (trx) => {
      const user = await this.findUser(tenantUuid, userUuid, trx)
      if (user.uuid === actingUserUuid) throw conflictError('E_OWN_ACCOUNT')
      if (await this.isLastAdmin(user, trx)) throw conflictError('E_LAST_ADMIN')
      if (await this.hasHistory(user)) throw conflictError('E_USER_HAS_HISTORY')

      await this.signOut(user, trx)
      await user.delete()
    })
  }

  /**
   * Runs `work` in a transaction that holds this company's team lock, so changes to its users
   * happen one at a time. Without it, two admins demoting each other at the same moment would
   * both pass the last-admin check and leave the company with none.
   */
  private async inTeamLock<T>(
    tenantUuid: Tenant['uuid'],
    work: (trx: TransactionClientContract) => Promise<T>
  ) {
    return db.transaction(async (trx) => {
      await trx.rawQuery('select pg_advisory_xact_lock(hashtext(?))', [`team:${tenantUuid}`])
      return work(trx)
    })
  }

  private async findUser(
    tenantUuid: Tenant['uuid'],
    userUuid: User['uuid'],
    trx: TransactionClientContract
  ) {
    return User.query({ client: trx })
      .where('tenant_uuid', tenantUuid)
      .where('uuid', userUuid)
      .firstOrFail()
  }

  private async findRole(tenantUuid: Tenant['uuid'], roleUuid: Role['uuid']) {
    const role = await Role.query().where('tenant_uuid', tenantUuid).where('uuid', roleUuid).first()
    if (!role) throw fieldError('roleUuid', 'doesExist', { field: 'role' })
    return role
  }

  /** Emails are unique within a company, the same person may work for two companies */
  private async assertEmailFree(tenantUuid: Tenant['uuid'], email: string) {
    const taken = await User.query().where('tenant_uuid', tenantUuid).where('email', email).first()
    if (taken) throw fieldError('email', 'isUnique', { field: 'email' })
  }

  /** Whether removing this user's access would leave the company without an active admin */
  private async isLastAdmin(user: User, trx: TransactionClientContract) {
    await user.load('role')
    if (!user.isActive || !user.role?.permissions.includes(WILDCARD_PERMISSION)) return false
    const admins = await User.query({ client: trx })
      .where('tenant_uuid', user.tenantUuid)
      .where('is_active', true)
      .whereHas('role', (role) => role.whereRaw('permissions::jsonb \\? ?', [WILDCARD_PERMISSION]))
    return admins.length <= 1
  }

  private async hasHistory(user: User) {
    const [activities, payments, documents] = await Promise.all([
      db.from('candidate_activities').where('performed_by_uuid', user.uuid).first(),
      db.from('candidate_payments').where('recorded_by_uuid', user.uuid).first(),
      db.from('candidate_documents').where('uploaded_by_uuid', user.uuid).first(),
    ])
    return Boolean(activities || payments || documents)
  }

  private async signOut(user: User, trx: TransactionClientContract) {
    await trx.from('auth_access_tokens').where('tokenable_id', user.uuid).delete()
  }
}
