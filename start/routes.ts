/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| Two areas:
| - Company (tenant) routes: everything the app uses. Wrapped in `middleware.tenant()`.
|   Every authenticated route declares the permission it requires via `middleware.can()`.
| - Platform routes: managing companies, protected by the platform admin key.
|
*/
import { safeEqual } from '@adonisjs/core/helpers'
import router from '@adonisjs/core/services/router'
import { AUDIT_ACTION } from '#shared/audit'
import { PERMISSIONS } from '#shared/permissions'
import env from '#start/env'
import { middleware } from '#start/kernel'
import { authThrottle, emailThrottle, platformThrottle, registerThrottle } from '#start/limiter'

const HealthChecksController = () => import('#controllers/health_checks_controller')
const AuthController = () => import('#controllers/auth_controller')
const TenantsController = () => import('#controllers/tenants_controller')
const UsersController = () => import('#controllers/users_controller')
const TradesController = () => import('#controllers/trades_controller')
const DashboardController = () => import('#controllers/dashboard_controller')
const CandidatesController = () => import('#controllers/candidates_controller')
const CandidateDocumentsController = () => import('#controllers/candidate_documents_controller')
const CompaniesController = () => import('#controllers/companies_controller')
const ContractsController = () => import('#controllers/contracts_controller')
const AgentsController = () => import('#controllers/agents_controller')
const PaymentsController = () => import('#controllers/payments_controller')
const AuditLogsController = () => import('#controllers/audit_logs_controller')
const PlatformTenantsController = () => import('#controllers/platform/tenants_controller')

/*
|--------------------------------------------------------------------------
| Company (tenant) routes
|--------------------------------------------------------------------------
*/
router
  .group(() => {
    // Auth
    router
      .group(() => {
        router.post('register', [AuthController, 'register']).use([authThrottle, registerThrottle])
        router.post('login', [AuthController, 'login']).use(authThrottle)
        router
          .post('forgot-password', [AuthController, 'forgotPassword'])
          .use([authThrottle, emailThrottle])
        router.post('reset-password', [AuthController, 'resetPassword']).use(authThrottle)
        router.post('verify-email', [AuthController, 'verifyEmail']).use(authThrottle)
        router
          .post('resend-verification', [AuthController, 'resendVerification'])
          .use([authThrottle, emailThrottle])
        router
          .group(() => {
            router.get('me', [AuthController, 'me'])
            router.post('logout', [AuthController, 'logout'])
            router.post('logout-others', [AuthController, 'logoutOthers'])
          })
          .use(middleware.auth())
      })
      .prefix('auth')

    // Users
    router
      .group(() => {
        router.get('/', [UsersController, 'index']).use(middleware.can(PERMISSIONS.users.view))
        router.get('/roles', [UsersController, 'roles']).use(middleware.can(PERMISSIONS.users.view))
        router
          .post('/', [UsersController, 'store'])
          .use([
            middleware.can(PERMISSIONS.users.create),
            middleware.audit(AUDIT_ACTION.userCreated),
          ])
        router
          .put('/:uuid', [UsersController, 'update'])
          .use([
            middleware.can(PERMISSIONS.users.update),
            middleware.audit(AUDIT_ACTION.userUpdated),
          ])
        router
          .post('/sign-out-all', [UsersController, 'signOutAll'])
          .use([
            middleware.can(PERMISSIONS.users.update),
            middleware.audit(AUDIT_ACTION.everyoneSignedOut),
          ])
        router
          .post('/:uuid/sign-out', [UsersController, 'signOut'])
          .use([
            middleware.can(PERMISSIONS.users.update),
            middleware.audit(AUDIT_ACTION.userSignedOut),
          ])
        router
          .delete('/:uuid', [UsersController, 'destroy'])
          .use([
            middleware.can(PERMISSIONS.users.delete),
            middleware.audit(AUDIT_ACTION.userDeleted),
          ])
      })
      .prefix('users')
      .use(middleware.auth())

    // Trades
    router
      .group(() => {
        router.get('/', [TradesController, 'index']).use(middleware.can(PERMISSIONS.trades.view))
        router
          .post('/', [TradesController, 'store'])
          .use([
            middleware.can(PERMISSIONS.trades.create),
            middleware.audit(AUDIT_ACTION.tradeCreated),
          ])
        router
          .get('/:uuid', [TradesController, 'show'])
          .use(middleware.can(PERMISSIONS.trades.view))
        router
          .put('/:uuid', [TradesController, 'update'])
          .use([
            middleware.can(PERMISSIONS.trades.update),
            middleware.audit(AUDIT_ACTION.tradeUpdated),
          ])
        router
          .delete('/:uuid', [TradesController, 'destroy'])
          .use([
            middleware.can(PERMISSIONS.trades.delete),
            middleware.audit(AUDIT_ACTION.tradeDeleted),
          ])
      })
      .prefix('trades')
      .use(middleware.auth())

    // Dashboard, candidates and the records they link to
    router
      .group(() => {
        router
          .get('dashboard', [DashboardController, 'show'])
          .use(middleware.can(PERMISSIONS.dashboard.view))
        router
          .get('candidates', [CandidatesController, 'index'])
          .use(middleware.can(PERMISSIONS.candidates.view))
        router
          .get('candidates/filter-options', [CandidatesController, 'filterOptions'])
          .use(middleware.can(PERMISSIONS.candidates.view))
        router
          .get('candidates/form-options', [CandidatesController, 'formOptions'])
          .use(middleware.can(PERMISSIONS.candidates.view))
        router
          .get('candidates/:uuid', [CandidatesController, 'show'])
          .use([
            middleware.can(PERMISSIONS.candidates.view),
            middleware.audit(AUDIT_ACTION.candidateViewed),
          ])
        router
          .post('candidates', [CandidatesController, 'store'])
          .use([
            middleware.can(PERMISSIONS.candidates.create),
            middleware.audit(AUDIT_ACTION.candidateCreated),
          ])
        router
          .put('candidates/:uuid', [CandidatesController, 'update'])
          .use([
            middleware.can(PERMISSIONS.candidates.update),
            middleware.audit(AUDIT_ACTION.candidateUpdated),
          ])
        router
          .post('candidates/:uuid/steps', [CandidatesController, 'recordStep'])
          .use([
            middleware.can(PERMISSIONS.candidates.update),
            middleware.audit(AUDIT_ACTION.candidateStepRecorded),
          ])
        // Documents are encrypted in storage and only served here, after these checks
        router
          .post('candidates/:uuid/documents', [CandidateDocumentsController, 'store'])
          .use([
            middleware.can(PERMISSIONS.candidates.update),
            middleware.audit(AUDIT_ACTION.documentUploaded),
          ])
        router
          .get('candidates/:uuid/documents/:documentUuid/download', [
            CandidateDocumentsController,
            'download',
          ])
          .use([
            middleware.can(PERMISSIONS.candidates.view),
            middleware.audit(AUDIT_ACTION.documentDownloaded),
          ])
        router
          .delete('candidates/:uuid/documents/:documentUuid', [
            CandidateDocumentsController,
            'destroy',
          ])
          .use([
            middleware.can(PERMISSIONS.candidates.update),
            middleware.audit(AUDIT_ACTION.documentDeleted),
          ])
        // Money: a candidate's ledger, and every entry of the company
        router
          .get('candidates/:uuid/payments', [PaymentsController, 'candidateLedger'])
          .use(middleware.can(PERMISSIONS.payments.view))
        router
          .post('candidates/:uuid/payments', [PaymentsController, 'store'])
          .use([
            middleware.can(PERMISSIONS.payments.create),
            middleware.audit(AUDIT_ACTION.paymentCreated),
          ])
        router
          .delete('candidates/:uuid/payments/:paymentUuid', [PaymentsController, 'destroy'])
          .use([
            middleware.can(PERMISSIONS.payments.delete),
            middleware.audit(AUDIT_ACTION.paymentDeleted),
          ])
        router
          .get('payments', [PaymentsController, 'index'])
          .use(middleware.can(PERMISSIONS.payments.view))
        router
          .get('payments/totals', [PaymentsController, 'totals'])
          .use(middleware.can(PERMISSIONS.payments.view))
        router
          .get('payments/trends', [PaymentsController, 'trends'])
          .use(middleware.can(PERMISSIONS.payments.view))
        router
          .get('payments/by-agent', [PaymentsController, 'collectedByAgent'])
          .use(middleware.can(PERMISSIONS.payments.view))
        // Employers, contracts (with their visas) and agents
        router
          .get('companies', [CompaniesController, 'index'])
          .use(middleware.can(PERMISSIONS.companies.view))
        router
          .post('companies', [CompaniesController, 'store'])
          .use([
            middleware.can(PERMISSIONS.companies.create),
            middleware.audit(AUDIT_ACTION.companyCreated),
          ])
        router
          .put('companies/:uuid', [CompaniesController, 'update'])
          .use([
            middleware.can(PERMISSIONS.companies.update),
            middleware.audit(AUDIT_ACTION.companyUpdated),
          ])
        router
          .delete('companies/:uuid', [CompaniesController, 'destroy'])
          .use([
            middleware.can(PERMISSIONS.companies.delete),
            middleware.audit(AUDIT_ACTION.companyDeleted),
          ])
        router
          .get('contracts', [ContractsController, 'index'])
          .use(middleware.can(PERMISSIONS.contracts.view))
        router
          .get('contracts/:uuid', [ContractsController, 'show'])
          .use(middleware.can(PERMISSIONS.contracts.view))
        router
          .post('contracts', [ContractsController, 'store'])
          .use([
            middleware.can(PERMISSIONS.contracts.create),
            middleware.audit(AUDIT_ACTION.contractCreated),
          ])
        router
          .put('contracts/:uuid', [ContractsController, 'update'])
          .use([
            middleware.can(PERMISSIONS.contracts.update),
            middleware.audit(AUDIT_ACTION.contractUpdated),
          ])
        router
          .delete('contracts/:uuid', [ContractsController, 'destroy'])
          .use([
            middleware.can(PERMISSIONS.contracts.delete),
            middleware.audit(AUDIT_ACTION.contractDeleted),
          ])
        router
          .get('agents', [AgentsController, 'index'])
          .use(middleware.can(PERMISSIONS.agents.view))
        router
          .post('agents', [AgentsController, 'store'])
          .use([
            middleware.can(PERMISSIONS.agents.create),
            middleware.audit(AUDIT_ACTION.agentCreated),
          ])
        router
          .put('agents/:uuid', [AgentsController, 'update'])
          .use([
            middleware.can(PERMISSIONS.agents.update),
            middleware.audit(AUDIT_ACTION.agentUpdated),
          ])
        router
          .delete('agents/:uuid', [AgentsController, 'destroy'])
          .use([
            middleware.can(PERMISSIONS.agents.delete),
            middleware.audit(AUDIT_ACTION.agentDeleted),
          ])
        // An agent's account: what they've been charged for their candidates and their payments
        router
          .get('agents/:uuid/account', [AgentsController, 'account'])
          .use(middleware.can([PERMISSIONS.agents.view, PERMISSIONS.payments.view]))
        router
          .post('agents/:uuid/payments', [AgentsController, 'recordPayment'])
          .use([
            middleware.can(PERMISSIONS.payments.create),
            middleware.audit(AUDIT_ACTION.agentPaymentCreated),
          ])
        router
          .delete('agents/:uuid/payments/:paymentUuid', [AgentsController, 'deletePayment'])
          .use([
            middleware.can(PERMISSIONS.payments.delete),
            middleware.audit(AUDIT_ACTION.agentPaymentDeleted),
          ])
        // Activity log
        router
          .get('audit-logs', [AuditLogsController, 'index'])
          .use(middleware.can(PERMISSIONS.audit.view))
      })
      .use(middleware.auth())
  })
  .use(middleware.tenant())

// Health: /live for Docker, /ready (database, disk, memory) for uptime monitoring
router
  .group(() => {
    router.get('live', [HealthChecksController, 'live'])
    router
      .get('ready', [HealthChecksController, 'ready'])
      .use(async ({ request, response }, next) => {
        const secret = env.get('MONITORING_SECRET')
        if (!secret || !safeEqual(request.header('x-monitoring-secret') ?? '', secret)) {
          return response.unauthorized({ message: 'Unauthorized access' })
        }
        return next()
      })
  })
  .prefix('health')

// Public company profile for the login page, also served when the company is deactivated
router
  .get('tenant/info', [TenantsController, 'info'])
  .use(middleware.tenant({ allowInactive: true }))

/*
|--------------------------------------------------------------------------
| Platform routes (no tenant)
|--------------------------------------------------------------------------
*/
router
  .group(() => {
    router.get('tenants', [PlatformTenantsController, 'index'])
    router.post('tenants', [PlatformTenantsController, 'store'])
    router.patch('tenants/:uuid', [PlatformTenantsController, 'update'])
    router.delete('tenants/:uuid', [PlatformTenantsController, 'destroy'])
    // One company's data: that company becomes the request's tenant
    router
      .group(() => {
        router.post('reset-sample-data', [PlatformTenantsController, 'resetSampleData'])
        router.get('users', [PlatformTenantsController, 'users'])
        router.get('roles', [PlatformTenantsController, 'roles'])
        router.post('users', [PlatformTenantsController, 'storeUser'])
        router.patch('users/:userUuid', [PlatformTenantsController, 'updateUser'])
        router.delete('users/:userUuid', [PlatformTenantsController, 'destroyUser'])
      })
      .prefix('tenants/:uuid')
      .use(middleware.platformTenant())
  })
  .prefix('platform')
  .use([platformThrottle, middleware.platform()])
