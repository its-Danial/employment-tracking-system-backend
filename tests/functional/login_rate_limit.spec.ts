import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { USER_FACTORY_PASSWORD, createTenant, createUser } from '#tests/helpers'

test.group('Login rate limit', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('blocks an account after 5 failed attempts, even with the right password', async ({
    client,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.viewer)
    const attempt = (password: string) =>
      client.post('/auth/login').header('X-Tenant', 'acme').json({ email: user.email, password })

    for (let i = 0; i < 5; i++) {
      const response = await attempt('wrong-password')
      response.assertStatus(400)
    }

    const blocked = await attempt(USER_FACTORY_PASSWORD)
    blocked.assertStatus(429)
    blocked.assertHeader('retry-after')
  })

  test('a successful login resets the failed attempt counter', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.viewer)
    const attempt = (password: string) =>
      client.post('/auth/login').header('X-Tenant', 'acme').json({ email: user.email, password })

    for (let i = 0; i < 4; i++) await attempt('wrong-password')
    const success = await attempt(USER_FACTORY_PASSWORD)
    success.assertStatus(200)

    // Counter starts over: 4 more failures are still allowed
    for (let i = 0; i < 4; i++) {
      const response = await attempt('wrong-password')
      response.assertStatus(400)
    }
  })
})
