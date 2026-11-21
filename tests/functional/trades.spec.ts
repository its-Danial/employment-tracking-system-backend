import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import Trade from '#models/trade'
import { createTenant, createToken, createUser } from '#tests/helpers'

test.group('Trades', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('enforces permissions per role', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const trade = await Trade.create({ tenantUuid: tenant.uuid, name: 'Welder' })
    const viewerToken = await createToken(await createUser(tenant, roles.viewer))
    const noRoleToken = await createToken(await createUser(tenant, null))

    const viewerList = await client
      .get('/trades')
      .header('X-Tenant', 'acme')
      .bearerToken(viewerToken)
    const viewerDelete = await client
      .delete(`/trades/${trade.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(viewerToken)
    const noRoleList = await client
      .get('/trades')
      .header('X-Tenant', 'acme')
      .bearerToken(noRoleToken)

    viewerList.assertStatus(200)
    viewerDelete.assertStatus(403)
    noRoleList.assertStatus(403)
  })

  test('search never returns another tenant’s trades', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    await Trade.create({ tenantUuid: tenant.uuid, name: 'Welder', description: 'Acme welder' })
    await Trade.create({
      tenantUuid: other.tenant.uuid,
      name: 'Welder',
      description: 'Other welder',
    })
    const token = await createToken(await createUser(tenant, roles.admin))

    const response = await client
      .get('/trades')
      .qs({ search: 'welder' })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(200)
    assert.deepEqual(
      response.body().data.map((trade: Trade) => trade.description),
      ['Acme welder']
    )
  })

  test('cannot read or update another tenant’s trade by uuid', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const otherTrade = await Trade.create({ tenantUuid: other.tenant.uuid, name: 'Mason' })
    const token = await createToken(await createUser(tenant, roles.admin))

    const show = await client
      .get(`/trades/${otherTrade.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    const update = await client
      .put(`/trades/${otherTrade.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ name: 'Hacked' })

    show.assertStatus(422)
    update.assertStatus(422)
  })

  test('updates a trade without changing its name', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const trade = await Trade.create({ tenantUuid: tenant.uuid, name: 'Welder' })
    const token = await createToken(await createUser(tenant, roles.manager))

    const response = await client
      .put(`/trades/${trade.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ name: 'Welder', description: 'Updated' })

    response.assertStatus(200)
    response.assertBodyContains({ data: { name: 'Welder', description: 'Updated' } })
  })

  test('rejects sorting by a column that is not whitelisted', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.admin))

    const response = await client
      .get('/trades')
      .qs({ sortBy: 'tenant_uuid' })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(422)
  })

  test('sorts the whole list before paginating', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    await Trade.createMany(
      [
        'Mason',
        'Welder',
        'Carpenter',
        'Plumber',
        'Electrician',
        'Painter',
        'Driver',
        'Cook',
        'Fitter',
        'Rigger',
        'Tailor',
        'Baker',
      ].map((name) => ({ tenantUuid: tenant.uuid, name }))
    )
    const token = await createToken(await createUser(tenant, roles.viewer))

    const response = await client
      .get('/trades')
      .qs({ page: 2, perPage: 10, sortBy: 'name', sortOrder: 'desc' })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(200)
    assert.deepEqual(
      response.body().data.map((trade: Trade) => trade.name),
      ['Carpenter', 'Baker']
    )
  })

  test('paginated lists return data and metadata', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    await Trade.createMany(
      ['Welder', 'Mason', 'Plumber'].map((name) => ({ tenantUuid: tenant.uuid, name }))
    )
    const token = await createToken(await createUser(tenant, roles.viewer))

    const response = await client
      .get('/trades')
      .qs({ page: 1, perPage: 10 })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(200)
    const { data, metadata } = response.body()
    assert.lengthOf(data, 3)
    assert.equal(metadata.total, 3)
    assert.properties(data[0], ['uuid', 'name', 'description', 'createdAt', 'updatedAt'])
  })
})
