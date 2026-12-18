// Load the official button only after the player opens the sign-in panel.
let loading, client, current

function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      clearTimeout(timer)
      script.remove()
      loading = null
      reject(new Error('Google Identity Services unavailable'))
    }
    const timer = setTimeout(fail, 12000)
    script.src = 'https://accounts.google.com/gsi/client?hl=hu'
    script.referrerPolicy = 'strict-origin-when-cross-origin'
    script.async = true
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timer)
      if (!window.google?.accounts?.id) return fail()
      resolve(window.google.accounts.id)
    }
    document.head.append(script)
  })
  return loading
}

export async function renderGoogle(element, config, onSignIn) {
  const sdk = await loadGoogle()
  if (!element.isConnected) return
  // Google recommends a single initialization per page. A successful sign-in reloads the game.
  if (!client) {
    sdk.initialize({
      client_id: config.clientId,
      nonce: config.nonce,
      auto_select: false,
      ux_mode: 'popup',
      callback: ({ credential, state }) => {
        if (credential && current && (!state || current.state === state)) {
          current.onSignIn({ credential, proof: client.proof })
        }
      },
    })
    client = config
  }
  const state = crypto.randomUUID()
  current = { state, onSignIn }
  element.replaceChildren()
  sdk.renderButton(element, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'signin_with',
    shape: 'pill',
    locale: 'hu',
    width: Math.min(400, element.clientWidth),
    state,
  })
}
