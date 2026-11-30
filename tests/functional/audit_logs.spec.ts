import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { test } from '@japa/runner'
import { CandidateFactory } from '#database/factories/candidate_factory'
import AuditLog from '#models/audit_log'
import Trade from '#models/trade'
import { AUDIT_ACTION } from '#shared/audit'
import env from '#start/env'
import { USER_FACTORY_PASSWORD, createTenant, createToken, createUser } from '#tests/helpers'

test.group('Activity log', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('records sign-ins, views and changes with who did them', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const clerk = await createUser(tenant, roles.dataEntry)
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const login = (password: string) =>
      client
        .post('/auth/login')
        .header('X-Tenant', 'acme')
        .header('User-Agent', 'Test browser')
        .json({ email: clerk.email, password })

    await login('wrong-password')
    const session = await login(USER_FACTORY_PASSWORD)
    const token = session.body().data.token.value
    const as = (request: ReturnType<typeof client.get>) =>
      request.header('X-Tenant', 'acme').bearerToken(token)
    await as(client.get(`/candidates/${candidate.uuid}`))
    // Refused, so not logged
    const refused = await as(client.post('/trades').json({ name: 'Welder' }))

    const logs = await AuditLog.query().where('tenant_uuid', tenant.uuid).orderBy('created_at')
    refused.assertStatus(403)
    assert.deepEqual(
      logs.map((log) => [log.action, log.userUuid, log.subjectUuid]),
      [
        [AUDIT_ACTION.loginFailed, clerk.uuid, null],
        [AUDIT_ACTION.login, clerk.uuid, null],
        [AUDIT_ACTION.candidateViewed, clerk.uuid, candidate.uuid],
      ]
    )
    assert.equal(logs[2].subjectType, 'candidate')
    assert.equal(logs[2].userName, clerk.fullName)
    assert.equal(logs[1].userAgent, 'Test browser')
  })

  test('a new record is logged with its own uuid', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.admin))

    const created = await client
      .post('/trades')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ name: 'Welder' })

    const log = await AuditLog.findByOrFail('action', AUDIT_ACTION.tradeCreated)
    assert.equal(log.subjectUuid, created.body().data.uuid)
  })

  test('only admins read the log, and only their own company', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const admin = await createUser(tenant, roles.admin)
    const managerToken = await createToken(await createUser(tenant, roles.manager))
    const trade = await Trade.create({ tenantUuid: tenant.uuid, name: 'Welder' })
    await AuditLog.createMany([
      {
        tenantUuid: tenant.uuid,
        userUuid: admin.uuid,
        userName: admin.fullName,
        userEmail: admin.email,
        action: AUDIT_ACTION.tradeUpdated,
        subjectType: 'trade',
        subjectUuid: trade.uuid,
      },
      {
        tenantUuid: other.tenant.uuid,
        action: AUDIT_ACTION.loginFailed,
        userEmail: 'x@other.test',
      },
    ])

    const asAdmin = await client
      .get('/audit-logs')
      .header('X-Tenant', 'acme')
      .bearerToken(await createToken(admin))
    const asManager = await client
      .get('/audit-logs')
      .header('X-Tenant', 'acme')
      .bearerToken(managerToken)

    asManager.assertStatus(403)
    asAdmin.assertStatus(200)
    assert.lengthOf(asAdmin.body().data, 1)
    asAdmin.assertBodyContains({
      data: [
        {
          action: AUDIT_ACTION.tradeUpdated,
          user: { uuid: admin.uuid, fullName: admin.fullName },
          subject: { type: 'trade', uuid: trade.uuid, label: 'Welder' },
        },
      ],
    })
  })

  test('an entry still says who it was after the user is deleted', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.admin))
    const leaver = await createUser(tenant, roles.viewer, { fullName: 'Leaver' })
    await client
      .post('/auth/login')
      .header('X-Tenant', 'acme')
      .json({ email: leaver.email, password: USER_FACTORY_PASSWORD })

    const deleted = await client
      .delete(`/users/${leaver.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    const login = await AuditLog.findByOrFail('action', AUDIT_ACTION.login)
    deleted.assertStatus(204)
    assert.isNull(login.userUuid)
    assert.equal(login.userName, 'Leaver')
  })

  test('a demo company keeps no addresses, devices or mistyped emails', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    tenant.isDemo = true
    await tenant.save()
    const clerk = await createUser(tenant, roles.viewer)
    const login = (email: string, password: string) =>
      client
        .post('/auth/login')
        .header('X-Tenant', 'acme')
        .header('User-Agent', 'Prospect browser')
        .json({ email, password })

    await login('typo@acme.test', 'wrong-password')
    await login(clerk.email, USER_FACTORY_PASSWORD)

    const logs = await AuditLog.query().where('tenant_uuid', tenant.uuid).orderBy('created_at')
    assert.deepEqual(
      logs.map((log) => [log.action, log.userEmail, log.ipAddress, log.userAgent]),
      [
        [AUDIT_ACTION.loginFailed, null, null, null],
        [AUDIT_ACTION.login, clerk.email, null, null],
      ]
    )
  })

  test('number searches and opening the log are recorded', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.admin))
    const get = (url: string) => client.get(url).header('X-Tenant', 'acme').bearerToken(token)

    await get('/candidates?search=Muhammad')
    await get('/candidates?search=AB1234567')
    await get('/candidates?search=AB1234567&page=2&perPage=20')
    await get('/audit-logs')
    await get('/audit-logs?page=2&perPage=10')

    const actions = await AuditLog.query().where('tenant_uuid', tenant.uuid).orderBy('created_at')
    assert.deepEqual(
      actions.map((log) => log.action),
      [AUDIT_ACTION.candidateSearched, AUDIT_ACTION.auditViewed]
    )
  })

  test('the database refuses to change or delete entries', async ({ assert }) => {
    const { tenant } = await createTenant('acme')
    const entry = await AuditLog.create({
      tenantUuid: tenant.uuid,
      action: AUDIT_ACTION.login,
      userEmail: 'a@acme.test',
    })
    const attempt = (work: (trx: TransactionClientContract) => Promise<unknown>) =>
      db.transaction(work)

    await assert.rejects(() =>
      attempt((trx) =>
        trx.from('audit_logs').where('uuid', entry.uuid).update({ action: 'auth.logout' })
      )
    )
    await assert.rejects(() =>
      attempt((trx) => trx.from('audit_logs').where('uuid', entry.uuid).delete())
    )
    await assert.rejects(() => attempt((trx) => trx.rawQuery('truncate audit_logs')))
    await entry.refresh()
    assert.equal(entry.action, AUDIT_ACTION.login)
  })

  test('platform actions are logged in the company, as the platform', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const user = await createUser(tenant, roles.viewer)

    const response = await client
      .patch(`/platform/tenants/${tenant.uuid}/users/${user.uuid}`)
      .header('X-Platform-Key', env.get('PLATFORM_ADMIN_KEY')!)
      .json({ fullName: 'Renamed' })

    const log = await AuditLog.findByOrFail('action', AUDIT_ACTION.userUpdated)
    response.assertStatus(200)
    assert.equal(log.tenantUuid, tenant.uuid)
    assert.isTrue(log.byPlatform)
    assert.isNull(log.userUuid)
    assert.equal(log.subjectUuid, user.uuid)
  })
})
