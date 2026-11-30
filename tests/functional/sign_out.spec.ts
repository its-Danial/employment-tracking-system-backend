import testUtils from '@adonisjs/core/services/test_utils'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import type User from '#models/user'
import { createTenant, createToken, createUser } from '#tests/helpers'

/** 200 while the token still works, 401 once it's signed out */
async function meStatus(client: ApiClient, token: string, tenant = 'acme') {
  const response = await client.get('/auth/me').header('X-Tenant', tenant).bearerToken(token)
  return response.status()
}

test.group('Signing out', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('signing out other devices keeps this one', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.viewer)
    const laptop = await createToken(user)
    const phone = await createToken(user)

    const response = await client
      .post('/auth/logout-others')
      .header('X-Tenant', 'acme')
      .bearerToken(laptop)

    response.assertStatus(204)
    assert.equal(await meStatus(client, laptop), 200)
    assert.equal(await meStatus(client, phone), 401)
  })

  test('an admin signs one user out, but not themselves', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const admin = await createUser(tenant, roles.admin)
    const clerk = await createUser(tenant, roles.dataEntry)
    const adminToken = await createToken(admin)
    const clerkToken = await createToken(clerk)
    const signOut = (user: User, token = adminToken) =>
      client.post(`/users/${user.uuid}/sign-out`).header('X-Tenant', 'acme').bearerToken(token)

    const byClerk = await signOut(admin, clerkToken)
    const self = await signOut(admin)
    const clerkOut = await signOut(clerk)

    byClerk.assertStatus(403)
    self.assertStatus(409)
    clerkOut.assertStatus(204)
    assert.equal(await meStatus(client, clerkToken), 401)
    assert.equal(await meStatus(client, adminToken), 200)
  })

  test('signing everyone out keeps the admin and other companies', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const adminToken = await createToken(await createUser(tenant, roles.admin))
    const clerkToken = await createToken(await createUser(tenant, roles.dataEntry))
    const otherToken = await createToken(await createUser(other.tenant, other.roles.viewer))

    const response = await client
      .post('/users/sign-out-all')
      .header('X-Tenant', 'acme')
      .bearerToken(adminToken)

    response.assertStatus(204)
    assert.equal(await meStatus(client, adminToken), 200)
    assert.equal(await meStatus(client, clerkToken), 401)
    assert.equal(await meStatus(client, otherToken, 'other'), 200)
  })
})
