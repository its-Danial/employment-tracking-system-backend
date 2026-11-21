import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import User from '#models/user'
import { USER_FACTORY_PASSWORD, createTenant, createToken, createUser } from '#tests/helpers'

test.group('Auth', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('logs in and returns the user permissions', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.viewer)

    const response = await client
      .post('/auth/login')
      .header('X-Tenant', 'acme')
      .json({ email: user.email.toUpperCase(), password: USER_FACTORY_PASSWORD })

    response.assertStatus(200)
    response.assertBodyContains({ data: { user: { email: user.email, role: { name: 'Viewer' } } } })
    const { user: body } = response.body().data
    assert.include(body.permissions, 'trades.view')
    assert.notProperty(body, 'password')
  })

  test('remember me keeps the session for 30 days, otherwise 12 hours', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.viewer)
    const login = (rememberMe: boolean) =>
      client
        .post('/auth/login')
        .header('X-Tenant', 'acme')
        .json({ email: user.email, password: USER_FACTORY_PASSWORD, rememberMe })
    const hoursLeft = (response: Awaited<ReturnType<typeof login>>) =>
      (new Date(response.body().data.token.expiresAt).getTime() - Date.now()) / 3_600_000

    const remembered = await login(true)
    const notRemembered = await login(false)

    assert.closeTo(hoursLeft(remembered), 30 * 24, 1)
    assert.closeTo(hoursLeft(notRemembered), 12, 1)
  })

  test('returns the same error for an unknown email and a wrong password', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.viewer)

    const wrongPassword = await client
      .post('/auth/login')
      .header('X-Tenant', 'acme')
      .json({ email: user.email, password: 'not-the-password' })
    const unknownEmail = await client
      .post('/auth/login')
      .header('X-Tenant', 'acme')
      .json({ email: 'nobody@acme.test', password: 'not-the-password' })

    wrongPassword.assertStatus(400)
    unknownEmail.assertStatus(400)
    wrongPassword.assertBody(unknownEmail.body())
  })

  test('rejects login for a disabled user', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.viewer, { isActive: false })

    const response = await client
      .post('/auth/login')
      .header('X-Tenant', 'acme')
      .json({ email: user.email, password: USER_FACTORY_PASSWORD })

    response.assertStatus(400)
  })

  test('cannot log in to another tenant with the same credentials', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    await createTenant('other')
    const user = await createUser(tenant, roles.admin)

    const response = await client
      .post('/auth/login')
      .header('X-Tenant', 'other')
      .json({ email: user.email, password: USER_FACTORY_PASSWORD })

    response.assertStatus(400)
  })

  test('rejects a token used against another tenant', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    await createTenant('other')
    const token = await createToken(await createUser(tenant, roles.admin))

    const sameTenant = await client.get('/auth/me').header('X-Tenant', 'acme').bearerToken(token)
    const otherTenant = await client.get('/auth/me').header('X-Tenant', 'other').bearerToken(token)

    sameTenant.assertStatus(200)
    otherTenant.assertStatus(401)
  })

  test('rejects a token after the user is disabled', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.admin)
    const token = await createToken(user)
    user.isActive = false
    await user.save()

    const response = await client.get('/auth/me').header('X-Tenant', 'acme').bearerToken(token)

    response.assertStatus(401)
  })

  test('returns 404 for an unknown tenant', async ({ client }) => {
    const response = await client.get('/tenant/info').header('X-Tenant', 'does-not-exist')
    response.assertStatus(404)
  })

  test('self registration cannot assign a role', async ({ client, assert }) => {
    const { roles } = await createTenant('acme')

    const response = await client.post('/auth/register').header('X-Tenant', 'acme').json({
      fullName: 'Sneaky User',
      email: 'sneaky@acme.test',
      password: 'Password@123',
      roleUuid: roles.admin.uuid,
    })

    response.assertStatus(201)
    const user = await User.findByOrFail('email', 'sneaky@acme.test')
    assert.isNull(user.roleUuid)
  })
})
