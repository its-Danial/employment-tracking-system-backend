import emitter from '@adonisjs/core/services/emitter'
import logger from '@adonisjs/core/services/logger'

// Account emails go out with `sendLater`, so a failed send never reaches the request and would
// otherwise disappear without a trace
emitter.on('queued:mail:error', ({ error, mailerName }) => {
  logger.error({ err: error, mailerName }, 'Email not sent')
})
