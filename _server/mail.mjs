export function makeDelivery(env, request = fetch) {
  const { MAIL_FROM, RESEND_API_KEY } = env
  if (!MAIL_FROM || /[\r\n]/.test(MAIL_FROM)) throw new Error('MAIL_FROM is required')
  if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY is required')
  return async (to, code) => {
    const message = {
      from: MAIL_FROM,
      to,
      subject: 'SakkArena – belépési kód',
      text:
        'A SakkArena belépési kódod: ' +
        code +
        '\n\n10 percig használhatod, egyetlen alkalommal. Ne add meg másnak!\nHa nem te kérted, hagyd figyelmen kívül ezt a levelet.',
    }
    const result = await request('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    })
    if (!result.ok) throw new Error('Mail service unavailable')
  }
}
