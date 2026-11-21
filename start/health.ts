import { DiskSpaceCheck, HealthChecks, MemoryHeapCheck } from '@adonisjs/core/health'
import { DbCheck } from '@adonisjs/lucid/database'
import db from '@adonisjs/lucid/services/db'

/**
 * What /health/ready checks: the database answers, and the server isn't out of disk or memory
 */
export const healthChecks = new HealthChecks().register([
  new DbCheck(db.connection()),
  new DiskSpaceCheck().cacheFor('1 hour'),
  new MemoryHeapCheck(),
])
