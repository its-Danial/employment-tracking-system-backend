import hash from '@adonisjs/core/services/hash'
import { type Infer } from '@vinejs/vine/types'
import InvalidCredentialsException from '#exceptions/invalid_credentials_exception'
import User from '#models/user'
import { type createUserValidator, type updateUserValidator } from '#validators/user_validator'

/**
 * All queries are scoped to the current tenant automatically (see BaseTenantModel)
 */
export class UserService {
  /**
   * Users without a role can log in but have no permissions until an admin assigns one
   */
  async createUser(payload: Infer<typeof createUserValidator>) {
    return User.create({ roleUuid: null, ...payload })
  }

  async listUsers() {
    return User.query().preload('role')
  }

  async getUserByUuid(userUuid: User['uuid']) {
    return User.query().where('uuid', userUuid).preload('role').firstOrFail()
  }

  async getUserByEmail(email: User['email']) {
    return User.findBy('email', email)
  }

  /**
   * Returns the user with their role, or throws for a wrong email/password or disabled account.
   * Both "wrong" cases share one message so the form can't be used to find which emails exist.
   */
  async verifyCredentials(email: User['email'], password: string) {
    const user = await this.getUserByEmail(email)
    if (!user) {
      // Hash anyway so an unknown email takes as long as a wrong password (timing attacks)
      await hash.make(password)
      throw new InvalidCredentialsException()
    }
    if (!(await user.verifyPassword(password))) throw new InvalidCredentialsException()
    if (!user.isActive) {
      throw new InvalidCredentialsException('errors.E_ACCOUNT_DISABLED')
    }
    await user.load('role')
    return user
  }

  async updateUser({ params, ...data }: Infer<typeof updateUserValidator>) {
    const user = await User.findOrFail(params.uuid)
    user.merge(data)
    await user.save()
    await user.load('role')
    return user
  }

  async deleteUser(userUuid: User['uuid']) {
    const user = await User.findOrFail(userUuid)
    await user.delete()
  }
}
