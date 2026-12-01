import testUtils from '@adonisjs/core/services/test_utils'
import mail from '@adonisjs/mail/services/main'
import { test } from '@japa/runner'
import AccountMail from '#mails/account_mail'
import User from '#models/user'
import UserToken from '#models/user_token'
import { USER_FACTORY_PASSWORD, createTenant, createToken, createUser } from '#tests/helpers'

const tokenFrom = (accountMail: AccountMail) => new URL(accountMail.link).searchParams.get('token')!

test.group('Account emails', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('a forgotten password can be reset once from the emailed link', async ({
    client,
    assert,
  }) => {
    const { mails } = mail.fake()
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.admin, { email: 'ali@acme.test' })
    const oldSession = await createToken(user)

    const request = await client
      .post('/auth/forgot-password')
      .header('X-Tenant', 'acme')
      .json({ email: 'ali@acme.test' })
    request.assertStatus(204)

    const [sent] = mails.queued() as AccountMail[]
    assert.equal(sent.kind, 'reset_password')
    assert.equal(sent.user.uuid, user.uuid)
    assert.match(sent.link, /^http:\/\/acme\.localhost:\d+\/auth\/reset-password\?token=/)
    // Only the hash is stored
    assert.isNull(await UserToken.findBy('token_hash', tokenFrom(sent)))

    const reset = await client
      .post('/auth/reset-password')
      .header('X-Tenant', 'acme')
      .json({ token: tokenFrom(sent), password: 'NewPassword@123' })
    reset.assertStatus(204)

    const login = await client
      .post('/auth/login')
      .header('X-Tenant', 'acme')
      .json({ email: 'ali@acme.test', password: 'NewPassword@123' })
    login.assertStatus(200)

    // Every older session is logged out, and the link doesn't work twice
    const me = await client.get('/auth/me').header('X-Tenant', 'acme').bearerToken(oldSession)
    me.assertStatus(401)
    const again = await client
      .post('/auth/reset-password')
      .header('X-Tenant', 'acme')
      .json({ token: tokenFrom(sent), password: 'Another@123' })
    again.assertStatus(400)
    again.assertBodyContains({ code: 'E_INVALID_LINK' })
  })

  test('forgot password answers the same for an unknown email and sends nothing', async ({
    client,
  }) => {
    const { mails } = mail.fake()
    await createTenant('acme')

    const response = await client
      .post('/auth/forgot-password')
      .header('X-Tenant', 'acme')
      .json({ email: 'nobody@acme.test' })

    response.assertStatus(204)
    mails.assertNoneQueued()
  })

  test('a reset link from one company does not work in another', async ({ client }) => {
    const { mails } = mail.fake()
    const { tenant, roles } = await createTenant('acme')
    await createTenant('other')
    await createUser(tenant, roles.admin, { email: 'ali@acme.test' })

    await client
      .post('/auth/forgot-password')
      .header('X-Tenant', 'acme')
      .json({ email: 'ali@acme.test' })
    const [sent] = mails.queued() as AccountMail[]

    const response = await client
      .post('/auth/reset-password')
      .header('X-Tenant', 'other')
      .json({ token: tokenFrom(sent), password: 'NewPassword@123' })
    response.assertStatus(400)
  })

  test('an admin adding someone sends a welcome email, but not in a demo company', async ({
    client,
    assert,
  }) => {
    const { mails } = mail.fake()
    const { tenant, roles } = await createTenant('acme')
    const demo = await createTenant('demo')
    demo.tenant.isDemo = true
    await demo.tenant.save()
    const newUser = (email: string) => ({
      fullName: 'Team Member',
      email,
      password: USER_FACTORY_PASSWORD,
      roleUuid: null,
    })

    const created = await client
      .post('/users')
      .header('X-Tenant', 'acme')
      .bearerToken(await createToken(await createUser(tenant, roles.admin)))
      .json(newUser('member@acme.test'))
    await client
      .post('/users')
      .header('X-Tenant', 'demo')
      .bearerToken(await createToken(await createUser(demo.tenant, demo.roles.admin)))
      .json(newUser('member@demo.test'))

    created.assertStatus(201)
    const queued = mails.queued() as AccountMail[]
    assert.deepEqual(
      queued.map((sent) => [sent.kind, sent.user.email]),
      [['welcome', 'member@acme.test']]
    )
    // Added by an admin, so they can log in straight away
    const member = await User.findByOrFail('email', 'member@acme.test')
    await member.refresh()
    assert.isNotNull(member.emailVerifiedAt)
  })

  test('renders the email in the request language', async ({ assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.admin)

    const english = new AccountMail(user, tenant, 'reset_password', 'http://x.test/a', 'en')
    const urdu = new AccountMail(user, tenant, 'reset_password', 'http://x.test/a', 'ur')
    await english.buildWithContents()
    await urdu.buildWithContents()

    assert.include(english.message.toJSON().message.html, 'Choose a new password')
    assert.include(urdu.message.toJSON().message.html, 'dir="rtl"')
    assert.include(urdu.message.toJSON().message.text, 'http://x.test/a')
  })
})
