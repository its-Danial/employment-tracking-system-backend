import hash from '@adonisjs/core/services/hash'
import InvalidCredentialsException from '#exceptions/invalid_credentials_exception'
import User from '#models/user'

/**
 * Login. Accounts are only created by a company admin (TeamService) or on the platform page.
 * All queries are scoped to the current tenant automatically (see BaseTenantModel)
 */
export class UserService {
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
}
