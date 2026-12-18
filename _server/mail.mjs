export function makeDelivery(env, request = fetch) {
  const from = env.MAIL_FROM?.trim()
  const brevo = env.BREVO_API_KEY?.trim()
  const key = brevo || env.RESEND_API_KEY?.trim()
  if (!from || !key || /[\r\n]/.test(from) || /\s/.test(key)) return null
  if (brevo && !/^[^\s<>@,]+@[^\s<>@,]+\.[^\s<>@,]+$/.test(from)) return null

  // Use only one provider, even if delivery fails after the request was accepted.
  const url = brevo ? 'https://api.brevo.com/v3/smtp/email' : 'https://api.resend.com/emails'
  const auth = brevo ? { 'api-key': key } : { Authorization: 'Bearer ' + key }
  return async (to, code) => {
    if (!/^\d{6}$/.test(code)) throw new Error('Invalid sign-in code')
    const subject = 'SakkArena – belépési kód'
    const note = 'A kód 10 percig érvényes, és csak egyszer használhatod. Ne add meg másnak!'
    const footer = 'Ha nem te kérted a kódot, hagyd figyelmen kívül ezt a levelet.'
    const text = `A SakkArena belépési kódod\n\n${code}\n\n${note}\n${footer}`
    const message = brevo
      ? {
          sender: { name: 'SakkArena', email: from },
          to: [{ email: to, contactPixelTrackingConsent: false, removeTrackingPixel: true }],
          subject,
          textContent: text,
          htmlContent:
            '<html lang="hu"><body style="font:16px/1.5 sans-serif"><h2>SakkArena</h2>' +
            '<p>A belépési kódod</p>' +
            `<strong style="font-size:30px;letter-spacing:4px">${code}</strong>` +
            `<p>${note}</p><p>${footer}</p></body></html>`,
        }
      : { from, to, subject, text }
    const result = await request(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    })
    if (!result.ok) throw new Error('Mail service unavailable')
    const receipt = await result.json()
    if (!(brevo ? receipt.messageId : receipt.id)) throw new Error('Missing delivery receipt')
  }
}
