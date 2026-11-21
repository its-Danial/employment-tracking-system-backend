import { BlockList, isIP } from 'node:net'
import { defineConfig } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'

/**
 * Addresses a reverse proxy can have: loopback and private networks (Docker, a VPS's internal
 * network). Only these may tell us the real client IP via X-Forwarded-For, so a client on the
 * internet can't fake its IP to dodge the rate limits.
 */
const privateNetworks = new BlockList()
privateNetworks.addSubnet('127.0.0.0', 8)
privateNetworks.addSubnet('10.0.0.0', 8)
privateNetworks.addSubnet('172.16.0.0', 12)
privateNetworks.addSubnet('192.168.0.0', 16)
privateNetworks.addAddress('::1', 'ipv6')
privateNetworks.addSubnet('fc00::', 7, 'ipv6')

const isTrustedProxy = (address: string) => {
  const ipv4 = address.replace(/^::ffff:/, '')
  const family = isIP(ipv4) === 4 ? 'ipv4' : 'ipv6'
  return privateNetworks.check(family === 'ipv4' ? ipv4 : address, family)
}

/**
 * The configuration settings used by the HTTP server
 */
export const http = defineConfig({
  generateRequestId: true,
  // Behind Caddy (see deploy/) request.ip() must be the visitor, not the proxy, or every user
  // would share one rate limit bucket
  trustProxy: (address) => isTrustedProxy(address),
  allowMethodSpoofing: false,

  /**
   * Enabling async local storage will let you access HTTP context
   * from anywhere inside your application.
   */
  useAsyncLocalStorage: true,

  /**
   * Manage cookies configuration. The settings for the session id cookie are
   * defined inside the "config/session.ts" file.
   */
  cookie: {
    domain: '',
    path: '/',
    maxAge: '2h',
    httpOnly: true,
    secure: app.inProduction,
    sameSite: 'lax',
  },
})
