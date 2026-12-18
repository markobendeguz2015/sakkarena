import { createTransport } from 'nodemailer'

const subject = 'SakkArena – belépési kód'
const note = 'A kód 10 percig érvényes, és csak egyszer használhatod. Ne add meg másnak!'
const footer = 'Ha nem te kérted a kódot, hagyd figyelmen kívül ezt a levelet.'

export function validAddress(address) {
  return (
    typeof address === 'string' &&
    address.length <= 254 &&
    /^[a-z0-9_+.%'-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address)
  )
}

function messageText(to, code) {
  if (!validAddress(to)) throw new Error('Invalid recipient')
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new Error('Invalid sign-in code')
  return `A SakkArena belépési kódod\n\n${code}\n\n${note}\n${footer}`
}

function gmailMessage(from, to, code) {
  return { from: { name: 'SakkArena', address: from }, to, subject, text: messageText(to, code) }
}

// Gmail's HTTPS API expects a complete RFC 2822 message in base64url.
const mime = createTransport({
  streamTransport: true,
  buffer: true,
  newline: 'windows',
  disableFileAccess: true,
  disableUrlAccess: true,
})

export async function gmailRaw(from, to, code) {
  const { message } = await mime.sendMail(gmailMessage(from, to, code))
  return message.toString('base64url')
}

function gmailSMTP(env, transport) {
  const user = env.SMTP_USER?.trim()
  // Google displays app passwords as four groups of four characters.
  const pass = env.SMTP_PASS?.replace(/\s/g, '')
  if (!/^[a-z0-9.]+@gmail\.com$/i.test(user) || !/^[a-z0-9]{16}$/i.test(pass)) return null

  const smtp = transport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    forceAuth: true,
    auth: { user, pass },
    connectionTimeout: 7000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    disableFileAccess: true,
    disableUrlAccess: true,
  })
  async function deliver(to, code) {
    const result = await smtp.sendMail(gmailMessage(user, to, code))
    if (!result.accepted?.includes(to)) throw new Error('Recipient not accepted')
  }
  deliver.verify = () => smtp.verify()
  return deliver
}

export function makeDelivery(env, request = fetch, transport = createTransport) {
  if (env.SMTP_USER?.trim() || env.SMTP_PASS?.trim()) return gmailSMTP(env, transport)
  const from = env.MAIL_FROM?.trim()
  const brevo = env.BREVO_API_KEY?.trim()
  const key = brevo || env.RESEND_API_KEY?.trim()
  if (!from || !key || /[\r\n]/.test(from) || /\s/.test(key)) return null
  if (brevo && !/^[^\s<>@,]+@[^\s<>@,]+\.[^\s<>@,]+$/.test(from)) return null

  // Use only one provider, even if delivery fails after the request was accepted.
  const url = brevo ? 'https://api.brevo.com/v3/smtp/email' : 'https://api.resend.com/emails'
  const auth = brevo ? { 'api-key': key } : { Authorization: 'Bearer ' + key }
  return async (to, code) => {
    const text = messageText(to, code)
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
