import { createRemoteJWKSet, errors, jwtVerify } from 'jose'

// Only trust the fixed Google JWKS endpoint, never a URL supplied by a token.
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), {
  timeoutDuration: 5000,
  cooldownDuration: 30000,
})

export function googleLogin(value, keys = googleKeys) {
  const clientId = value?.trim()
  if (!/^\d+(-[a-zA-Z0-9_-]+)?\.apps\.googleusercontent\.com$/.test(clientId)) return null

  async function verify(credential, nonce, expectedEmail) {
    if (typeof credential !== 'string' || credential.length > 8192) return null
    try {
      const { payload } = await jwtVerify(credential, keys, {
        algorithms: ['RS256'],
        issuer: ['accounts.google.com', 'https://accounts.google.com'],
        audience: clientId,
        requiredClaims: ['sub', 'iat', 'exp', 'nonce'],
        maxTokenAge: '10m',
        clockTolerance: 10,
      })
      if (payload.aud !== clientId || (payload.azp !== undefined && payload.azp !== clientId)) return null
      if (
        expectedEmail &&
        (payload.email_verified !== true || payload.email?.toLowerCase() !== expectedEmail)
      )
        return null
      if (
        payload.nonce !== nonce ||
        typeof payload.sub !== 'string' ||
        !payload.sub ||
        payload.sub.length > 255
      )
        return null
      return payload.sub
    } catch (error) {
      if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout)) return null
      throw new Error('Google verification unavailable')
    }
  }
  return { clientId, verify }
}
