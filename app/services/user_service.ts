import hash from '@adonisjs/core/services/hash'
import { type Infer } from '@vinejs/vine/types'
import InvalidCredentialsException from '#exceptions/invalid_credentials_exception'
import User from '#models/user'
import { type registerValidator } from '#validators/auth_validator'

/**
 * Sign up and login. Managing a company's users is TeamService.
 * All queries are scoped to the current tenant automatically (see BaseTenantModel)
 */
export class UserService {
  /**
   * Users without a role can log in but have no permissions until an admin assigns one
   */
  async createUser(payload: Infer<typeof registerValidator>) {
    // Unverified until they click the link in the email AccountService sends
    return User.create({ roleUuid: null, emailVerifiedAt: null, ...payload })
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
    // Only said after the right password, so it doesn't reveal which emails have accounts
    if (!user.emailVerifiedAt) {
      throw new InvalidCredentialsException('errors.E_EMAIL_NOT_VERIFIED')
    }
    await user.load('role')
    return user
  }
}
