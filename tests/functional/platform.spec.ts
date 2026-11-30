import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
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

test.group('Platform: company details, users and demo data', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('edits a company and manages its users', async ({ client, assert }) => {
    const created = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json(newCompany('gulf'))
    const tenantUuid = created.body().data.uuid

    const edited = await client
      .patch(`/platform/tenants/${tenantUuid}`)
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({
        tagline: 'Manpower for the Gulf',
      })
    const roles = await client
      .get(`/platform/tenants/${tenantUuid}/roles`)
      .header('X-Platform-Key', PLATFORM_KEY)
    const viewerRole = roles.body().data.find((role: { name: string }) => role.name === 'Viewer')
    const added = await client
      .post(`/platform/tenants/${tenantUuid}/users`)
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({
        fullName: 'Second Person',
        email: 'second@gulf.test',
        password: 'Password@123',
        roleUuid: viewerRole.uuid,
      })
    const users = await client
      .get(`/platform/tenants/${tenantUuid}/users`)
      .header('X-Platform-Key', PLATFORM_KEY)

    edited.assertBodyContains({ data: { tagline: 'Manpower for the Gulf' } })
    added.assertStatus(201)
    assert.lengthOf(users.body().data, 2)
  })

  test("can't give a user another company's role", async ({ client }) => {
    const gulf = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json(newCompany('gulf'))
    const other = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({
        ...newCompany('other'),
        name: 'Other Co',
      })
    const otherRoles = await client
      .get(`/platform/tenants/${other.body().data.uuid}/roles`)
      .header('X-Platform-Key', PLATFORM_KEY)

    const response = await client
      .post(`/platform/tenants/${gulf.body().data.uuid}/users`)
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({
        fullName: 'Wrong Role',
        email: 'wrong@gulf.test',
        password: 'Password@123',
        roleUuid: otherRoles.body().data[0].uuid,
      })

    response.assertStatus(422)
  })

  test('a demo company gets sample data and can be reset, a real one never', async ({
    client,
    assert,
  }) => {
    const demo = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({
        ...newCompany('gulf-demo'),
        // The sample staff would use this email too, it must not collide
        admin: { fullName: 'Demo Admin', email: 'admin@gulf-demo.test', password: 'Password@123' },
        withSampleData: true,
      })
    const real = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({
        ...newCompany('gulf'),
        name: 'Gulf Real',
      })

    const login = await client
      .post('/auth/login')
      .header('X-Tenant', 'gulf-demo')
      .json({ email: 'admin@gulf-demo.test', password: 'Password@123' })
    const dashboard = await client
      .get('/dashboard')
      .header('X-Tenant', 'gulf-demo')
      .bearerToken(login.body().data.token.value)
    // Demo companies are public, so the sample staff don't get a known password
    const sampleStaffLogin = await client
      .post('/auth/login')
      .header('X-Tenant', 'gulf-demo')
      .json({ email: 'manager@gulf-demo.test', password: 'Password@123' })
    const resetDemo = await client
      .post(`/platform/tenants/${demo.body().data.uuid}/reset-sample-data`)
      .header('X-Platform-Key', PLATFORM_KEY)
    const resetReal = await client
      .post(`/platform/tenants/${real.body().data.uuid}/reset-sample-data`)
      .header('X-Platform-Key', PLATFORM_KEY)

    // The admin plus manager, data entry, viewer, a disabled user and one without a role
    demo.assertBodyContains({ data: { isDemo: true, userCount: 6 } })
    assert.isAbove(dashboard.body().data.totalCandidates, 0)
    assert.notEqual(sampleStaffLogin.status(), 200)
    resetDemo.assertStatus(200)
    resetDemo.assertBodyContains({ data: { userCount: 6 } })
    resetReal.assertStatus(409)

    // Every placed candidate takes one place on their visa
    const tenantUuid = resetDemo.body().data.uuid
    const [{ allocated }] = await db
      .from('contract_visas')
      .where('tenant_uuid', tenantUuid)
      .sum('allocated_visas as allocated')
    const [{ placed }] = await db
      .from('candidates')
      .where('tenant_uuid', tenantUuid)
      .whereNotNull('contract_visa_uuid')
      .count('* as placed')
    assert.isAbove(Number(placed), 0)
    assert.equal(Number(allocated), Number(placed))
  }).timeout(60_000)

  test('deletes a deactivated company with everything it owns, after typing its subdomain', async ({
    client,
    assert,
  }) => {
    const create = (subdomain: string, name: string) =>
      client
        .post('/platform/tenants')
        .header('X-Platform-Key', PLATFORM_KEY)
        .json({ ...newCompany(subdomain), name })
    const doomedResponse = await create('gulf', 'Gulf Recruiters')
    const keptResponse = await create('oman', 'Oman Recruiters')
    const doomed = doomedResponse.body().data
    const kept = keptResponse.body().data
    const remove = (subdomain: string) =>
      client
        .delete(`/platform/tenants/${doomed.uuid}`)
        .header('X-Platform-Key', PLATFORM_KEY)
        .json({ subdomain })

    const whileActive = await remove('gulf')
    await client
      .patch(`/platform/tenants/${doomed.uuid}`)
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({ isActive: false })
    const wrongConfirmation = await remove('oman')
    const deleted = await remove('gulf')
    const keptLogin = await client
      .post('/auth/login')
      .header('X-Tenant', 'oman')
      .json({ email: 'admin@gulf.test', password: 'Password@123' })

    whileActive.assertStatus(409)
    wrongConfirmation.assertStatus(422)
    deleted.assertStatus(204)
    for (const table of ['tenants', 'users', 'roles', 'audit_logs']) {
      const column = table === 'tenants' ? 'uuid' : 'tenant_uuid'
      assert.isNull(await db.from(table).where(column, doomed.uuid).first(), table)
    }
    assert.isNotNull(await db.from('tenants').where('uuid', kept.uuid).first())
    // The other company's activity log is untouched
    assert.isNotNull(await db.from('audit_logs').where('tenant_uuid', kept.uuid).first())
    keptLogin.assertStatus(200)
  })

  test('company names are unique, also when editing', async ({ client }) => {
    const first = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json(newCompany('gulf'))
    const sameName = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json(newCompany('oman'))
    const other = await client
      .post('/platform/tenants')
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({ ...newCompany('qatar'), name: 'Qatar Recruiters' })
    const renameToTaken = await client
      .patch(`/platform/tenants/${other.body().data.uuid}`)
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({ name: 'Gulf Recruiters' })
    const keepOwnName = await client
      .patch(`/platform/tenants/${first.body().data.uuid}`)
      .header('X-Platform-Key', PLATFORM_KEY)
      .json({ name: 'Gulf Recruiters' })

    sameName.assertStatus(422)
    renameToTaken.assertStatus(422)
    keepOwnName.assertStatus(200)
  })

  test('a malformed company uuid is not found, not a server error', async ({ client }) => {
    const response = await client
      .get(`/platform/tenants/${'-'.repeat(36)}/users`)
      .header('X-Platform-Key', PLATFORM_KEY)

    response.assertStatus(404)
  })
})
