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

// Inline styles and table layout keep the code readable without remote images or webfonts.
function messageHtml(code) {
  const ribbon = [0, 1]
    .map(
      (row) =>
        '<tr>' +
        Array.from(
          { length: 24 },
          (_, column) =>
            `<td height="10" bgcolor="${(column + row) % 2 ? '#715584' : '#f1c783'}" style="font-size:0;line-height:0">&nbsp;</td>`,
        ).join('') +
        '</tr>',
    )
    .join('')
  return `<!doctype html>
<html lang="hu">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${subject}</title>
</head>
<body style="margin:0;background:#171329">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">A belépéshez térj vissza a SakkArena ablakába. A kódot 10 percen belül használhatod fel.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#171329">
    <tr><td align="center" style="padding:32px 12px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#302440" style="max-width:500px;border:1px solid #534266;border-radius:22px;border-spacing:0">
        <tr><td align="center" style="padding:26px 16px 21px;color:#fff9ee;font:bold 29px Georgia,serif">
          <span aria-hidden="true" style="color:#ffda91;font-size:36px">♞</span> Sakk<span style="color:#ffda91">Arena</span>
        </td></tr>
        <tr><td><table aria-hidden="true" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed">${ribbon}</table></td></tr>
        <tr><td align="center" style="padding:28px 18px 24px;font-family:Arial,sans-serif;color:#eee8fa">
          <h1 style="margin:0 0 12px;color:#fff9ee;font:bold 26px Georgia,serif">A belépési kódod</h1>
          <p style="margin:0 0 22px;font-size:16px;line-height:24px">Írd be ezt a hat számjegyet a játékban.</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:320px">
            <tr><td align="center" bgcolor="#ffda91" style="padding:17px 0 17px 6px;border-radius:14px;color:#251834;font:bold 36px/44px 'Courier New',monospace;letter-spacing:6px;white-space:nowrap;user-select:all">${code}</td></tr>
          </table>
          <p style="margin:16px 0 0;font-size:15px;line-height:23px">A kód <strong style="color:#ffda91">10 percig</strong> érvényes, és csak egyszer használhatod.</p>
        </td></tr>
        <tr><td align="center" style="border-top:1px solid #534266;padding:20px;color:#d4c9e2;font:14px/21px Arial,sans-serif">
          <strong style="color:#fff9ee">A kódot senkivel se oszd meg.</strong><br>${footer}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`
}

function gmailMessage(from, to, code) {
  return {
    from: { name: 'SakkArena', address: from },
    to,
    subject,
    text: messageText(to, code),
    html: messageHtml(code),
  }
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
          htmlContent: messageHtml(code),
        }
      : { from, to, subject, text, html: messageHtml(code) }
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
