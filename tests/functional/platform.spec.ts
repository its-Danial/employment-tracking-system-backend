import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import env from '#start/env'

const PLATFORM_KEY = env.get('PLATFORM_ADMIN_KEY')!

const newCompany = (subdomain: string) => ({
  name: 'Gulf Recruiters',
  subdomain,
  contactEmail: 'info@gulf.test',
  admin: { fullName: 'Gulf Admin', email: 'admin@gulf.test', password: 'Password@123' },
})

test.group('Platform: companies', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('requires the platform admin key', async ({ client }) => {
    const withoutKey = await client.get('/platform/tenants')
    const wrongKey = await client.get('/platform/tenants').header('X-Platform-Key', 'nope')

    withoutKey.assertStatus(401)
    wrongKey.assertStatus(401)
  })

  test('creates a company whose admin can log in with full access', async ({ client, assert }) => {
    const created = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json(newCompany('gulf'))
    created.assertStatus(201)
    created.assertBodyContains({ data: { subdomain: 'gulf', isActive: true } })

    const login = await client
      .post('/auth/login')
      .header('X-Tenant', 'gulf')
      .json({ email: 'admin@gulf.test', password: 'Password@123' })
    login.assertStatus(200)
    assert.deepEqual(login.body().data.user.permissions, ['*'])

    const list = await client.get('/platform/tenants').header('X-Platform-Key', PLATFORM_KEY)
    list.assertBodyContains({ data: [{ subdomain: 'gulf', userCount: 1 }] })
  })

  test('rejects reserved and badly formatted subdomains', async ({ client }) => {
    for (const subdomain of ['api', 'Has Spaces', '-dash', 'a'.repeat(40)]) {
      const response = await client
        .post('/platform/tenants')
        .header('X-Platform-Key', PLATFORM_KEY)
        .json(newCompany(subdomain))
      response.assertStatus(422)
    }
  })

  test('a deactivated company is locked out, its public info still loads', async ({ client }) => {
    const created = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json(newCompany('gulf'))

    await client
      .patch(`/platform/tenants/${created.body().data.uuid}`)
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({ isActive: false })

    const login = await client
      .post('/auth/login')
      .header('X-Tenant', 'gulf')
      .json({ email: 'admin@gulf.test', password: 'Password@123' })
    const info = await client.get('/tenant/info').header('X-Tenant', 'gulf')

    login.assertStatus(403)
    info.assertStatus(200)
    info.assertBodyContains({ data: { isActive: false } })
  })
})
