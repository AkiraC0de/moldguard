import assert from "node:assert/strict"
import { register } from "node:module"
import { beforeEach, test } from "node:test"

register("./support/loader.mjs", import.meta.url)

const { Platform } = await import("./support/stubs/react-native.mjs")
Platform.OS = "web"
const storage = (await import("./support/stubs/async-storage.mjs")).default
const google = await import("../src/lib/google.js")
const session = await import("../src/lib/session.js")
const auth = await import("../src/lib/auth.js")
const api = await import("../src/lib/api.js")

const SESSION_KEY = "moldguard.auth.session"
const NONCE_KEY = "moldguard.auth.google.nonce"
const VERIFY_FAILED = "Google sign-in could not be verified. Please try again."

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url")
}

function makeJwt(payload) {
  return `${base64url({ alg: "none", typ: "JWT" })}.${base64url(payload)}.signature`
}

let tokenSequence = 0

function accessToken(expSeconds = Math.floor(Date.now() / 1000) + 900) {
  tokenSequence += 1
  return makeJwt({ sub: "user-1", exp: expSeconds, jti: `token-${tokenSequence}` })
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
  }
}

function installSessionStorage() {
  const values = new Map()
  globalThis.sessionStorage = {
    getItem: key => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  }
  return values
}

function installWindow(href = "https://app.example/") {
  const state = { href, replaced: 0, assigned: [] }
  globalThis.window = {
    location: {
      get href() { return state.href },
      get hash() {
        const index = state.href.indexOf("#")
        return index === -1 ? "" : state.href.slice(index)
      },
      get pathname() { return new URL(state.href).pathname },
      get search() { return new URL(state.href).search },
      assign(next) { state.assigned.push(next) },
    },
    history: { replaceState() { state.replaced += 1 } },
  }
  return state
}

async function beginGoogle() {
  const state = installWindow()
  const values = installSessionStorage()
  await google.startGoogleSignIn()
  assert.equal(state.assigned.length, 1)
  const url = new URL(state.assigned[0])
  const nonce = url.searchParams.get("nonce")
  const stateParam = url.searchParams.get("state")
  return { state, values, nonce, stateParam, url }
}

beforeEach(async () => {
  await session.clearSession()
  storage.__reset()
  installSessionStorage()
})

test("web sign-in stores a cryptographic nonce and state before redirecting", async () => {
  const { values, nonce, stateParam, url } = await beginGoogle()

  assert.equal(url.origin, "https://accounts.google.com")
  assert.equal(url.searchParams.get("response_type"), "id_token")
  assert.equal(url.searchParams.get("client_id"), "test-google-client-id")
  assert.match(nonce, /^[0-9a-f]{64}$/)
  assert.match(stateParam, /^[0-9a-f]{64}$/)

  const pending = JSON.parse(values.get(NONCE_KEY))
  assert.equal(pending.nonce, nonce)
  assert.equal(pending.state, stateParam)
  assert.equal(typeof pending.createdAt, "number")
})

test("sign-in refuses to redirect when browser storage is unavailable", async () => {
  const state = installWindow()
  delete globalThis.sessionStorage

  await assert.rejects(google.startGoogleSignIn(), /browser storage/)
  assert.equal(state.assigned.length, 0)
})

test("a redirect with matching state and ID-token nonce is accepted and consumed", async () => {
  const { state, values, nonce, stateParam } = await beginGoogle()
  const token = makeJwt({ sub: "google-user", nonce })
  state.href = `https://app.example/#id_token=${token}&state=${stateParam}`

  const result = google.consumeGoogleRedirect()

  assert.equal(result.idToken, token)
  assert.equal(values.has(NONCE_KEY), false)
  assert.equal(state.replaced, 1)
})

test("a redirect without a stored nonce is rejected", async () => {
  const state = installWindow("https://app.example/#id_token=header.payload.signature&state=abc")
  installSessionStorage()

  const result = google.consumeGoogleRedirect()

  assert.deepEqual(result, { error: VERIFY_FAILED })
  assert.equal(state.replaced, 1)
})

test("a redirect with mismatched state is rejected", async () => {
  const { state, nonce } = await beginGoogle()
  state.href = `https://app.example/#id_token=${makeJwt({ nonce })}&state=wrong-state`

  assert.deepEqual(google.consumeGoogleRedirect(), { error: VERIFY_FAILED })
})

test("a redirect whose ID token carries the wrong nonce is rejected", async () => {
  const { state, stateParam } = await beginGoogle()
  state.href = `https://app.example/#id_token=${makeJwt({ nonce: "not-the-stored-nonce" })}&state=${stateParam}`

  assert.deepEqual(google.consumeGoogleRedirect(), { error: VERIFY_FAILED })
})

test("a redirect older than the nonce lifetime is rejected", async () => {
  const { state, values, nonce, stateParam } = await beginGoogle()
  const pending = JSON.parse(values.get(NONCE_KEY))
  values.set(NONCE_KEY, JSON.stringify({ ...pending, createdAt: Date.now() - 11 * 60 * 1000 }))
  state.href = `https://app.example/#id_token=${makeJwt({ nonce })}&state=${stateParam}`

  assert.deepEqual(google.consumeGoogleRedirect(), { error: VERIFY_FAILED })
})

test("web sessions persist no refresh token in storage", async () => {
  const full = {
    accessToken: accessToken(),
    refreshToken: "refresh-token-value",
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  }
  await session.saveSession(full)

  const persisted = JSON.parse(storage.__raw(SESSION_KEY))
  assert.equal("refreshToken" in persisted, false)
  assert.equal(persisted.accessToken, full.accessToken)

  const loaded = await session.loadSession()
  assert.equal(loaded.refreshToken, "refresh-token-value")
})

test("legacy persisted refresh tokens are discarded and scrubbed from storage", async () => {
  storage.__seed(SESSION_KEY, JSON.stringify({
    accessToken: accessToken(),
    refreshToken: "legacy-refresh-token",
    expiresAt: Date.now() + 600_000,
    user: null,
  }))

  const loaded = await session.loadSession()

  assert.equal(loaded.refreshToken, undefined)
  assert.equal("refreshToken" in JSON.parse(storage.__raw(SESSION_KEY)), false)
})

test("clearing the session removes both the memory cache and stored copy", async () => {
  await session.saveSession({
    accessToken: accessToken(),
    refreshToken: "refresh-token-value",
    expiresAt: Date.now() + 600_000,
    user: null,
  })

  await session.clearSession()

  assert.equal(await session.loadSession(), null)
  assert.equal(storage.__raw(SESSION_KEY), null)
})

test("apiGet refreshes once on 401 and retries with the new access token", async () => {
  const oldToken = accessToken()
  const newToken = accessToken()
  await session.saveSession({
    accessToken: oldToken,
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  })

  const calls = []
  let readingCalls = 0
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, authorization: options.headers?.authorization })
    if (url.endsWith("/api/devices/dev-1/reading")) {
      readingCalls += 1
      return readingCalls === 1
        ? jsonResponse(401, { error: "Authentication required" })
        : jsonResponse(200, { value: 42 })
    }
    if (url.endsWith("/api/auth/refresh")) {
      return jsonResponse(200, { accessToken: newToken, refreshToken: "refresh-2" })
    }
    throw new Error(`unexpected fetch ${url}`)
  }

  const data = await api.apiGet("/api/devices/dev-1/reading")

  assert.deepEqual(data, { value: 42 })
  assert.deepEqual(calls.map(call => call.url), [
    "https://api.test/api/devices/dev-1/reading",
    "https://api.test/api/auth/refresh",
    "https://api.test/api/devices/dev-1/reading",
  ])
  assert.equal(calls[0].authorization, `Bearer ${oldToken}`)
  assert.equal(calls[2].authorization, `Bearer ${newToken}`)
  const saved = await session.loadSession()
  assert.equal(saved.accessToken, newToken)
  assert.equal(saved.refreshToken, "refresh-2")
})

test("a failed refresh clears the session and throws an honest auth error", async () => {
  await session.saveSession({
    accessToken: accessToken(),
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  })

  const urls = []
  globalThis.fetch = async url => {
    urls.push(url)
    if (url.endsWith("/api/auth/refresh")) return jsonResponse(401, { error: "Invalid refresh token" })
    return jsonResponse(401, { error: "Authentication required" })
  }

  await assert.rejects(
    api.apiGet("/api/devices/dev-1/reading"),
    error => error instanceof auth.AuthError
      && error.status === 401
      && error.message === auth.SESSION_EXPIRED_MESSAGE,
  )

  assert.equal(await session.loadSession(), null)
  assert.equal(storage.__raw(SESSION_KEY), null)
  assert.equal(urls.filter(url => url.endsWith("/api/auth/refresh")).length, 1)
})

test("a refresh that resolves after sign-out is discarded", async () => {
  const oldToken = accessToken()
  const newToken = accessToken()
  await session.saveSession({
    accessToken: oldToken,
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  })

  let resolveRefresh
  globalThis.fetch = async url => {
    if (url.endsWith("/api/auth/refresh")) {
      return new Promise(resolve => {
        resolveRefresh = () => resolve(jsonResponse(200, {
          accessToken: newToken,
          refreshToken: "refresh-2",
        }))
      })
    }
    if (url.endsWith("/api/auth/logout")) return jsonResponse(200, {})
    throw new Error(`unexpected fetch ${url}`)
  }

  const current = await session.loadSession()
  const refreshing = auth.recoverSessionAfterUnauthorized(current)
  await Promise.resolve()
  assert.equal(typeof resolveRefresh, "function")

  await auth.signOut(current)
  assert.equal(await session.loadSession(), null)

  resolveRefresh()
  const outcome = await refreshing.then(
    value => ({ value }),
    error => ({ error }),
  )

  assert.equal(await session.loadSession(), null)
  assert.equal(storage.__raw(SESSION_KEY), null)
  assert.ok(outcome.error instanceof auth.AuthError)
  assert.equal(outcome.error.status, 401)
})

test("a normal refresh still persists rotated tokens", async () => {
  const newToken = accessToken()
  await session.saveSession({
    accessToken: accessToken(),
    refreshToken: "refresh-1",
    expiresAt: Date.now() - 1_000,
    user: { id: "user-1" },
  })

  globalThis.fetch = async url => {
    if (url.endsWith("/api/auth/refresh")) {
      return jsonResponse(200, { accessToken: newToken, refreshToken: "refresh-2" })
    }
    throw new Error(`unexpected fetch ${url}`)
  }

  const refreshed = await auth.getSession()

  assert.equal(refreshed.accessToken, newToken)
  assert.equal(refreshed.refreshToken, "refresh-2")
  assert.equal(JSON.parse(storage.__raw(SESSION_KEY)).accessToken, newToken)
  assert.equal("refreshToken" in JSON.parse(storage.__raw(SESSION_KEY)), false)
  const loaded = await session.loadSession()
  assert.equal(loaded.accessToken, newToken)
  assert.equal(loaded.refreshToken, "refresh-2")
})

test("a 401 after a successful refresh stops after one retry", async () => {
  await session.saveSession({
    accessToken: accessToken(),
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  })

  let readingCalls = 0
  let refreshCalls = 0
  globalThis.fetch = async url => {
    if (url.endsWith("/api/auth/refresh")) {
      refreshCalls += 1
      return jsonResponse(200, { accessToken: accessToken(), refreshToken: "refresh-2" })
    }
    readingCalls += 1
    return jsonResponse(401, { error: "Authentication required" })
  }

  await assert.rejects(api.apiGet("/api/devices/dev-1/reading"), /session expired/i)

  assert.equal(readingCalls, 2)
  assert.equal(refreshCalls, 1)
  assert.equal(await session.loadSession(), null)
})

test("concurrent 401s share a single refresh request", async () => {
  const oldToken = accessToken()
  const newToken = accessToken()
  await session.saveSession({
    accessToken: oldToken,
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  })

  let refreshCalls = 0
  globalThis.fetch = async (url, options = {}) => {
    if (url.endsWith("/api/auth/refresh")) {
      refreshCalls += 1
      await new Promise(resolve => setTimeout(resolve, 20))
      return jsonResponse(200, { accessToken: newToken, refreshToken: "refresh-2" })
    }
    return options.headers?.authorization === `Bearer ${oldToken}`
      ? jsonResponse(401, { error: "Authentication required" })
      : jsonResponse(200, { value: 7 })
  }

  const results = await Promise.all([
    api.apiGet("/api/devices/dev-1/reading"),
    api.apiGet("/api/devices/dev-2/reading"),
  ])

  assert.deepEqual(results, [{ value: 7 }, { value: 7 }])
  assert.equal(refreshCalls, 1)
})

test("a session without a refresh token is cleared instead of looping", async () => {
  storage.__seed(SESSION_KEY, JSON.stringify({
    accessToken: accessToken(),
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  }))

  let refreshCalls = 0
  globalThis.fetch = async url => {
    if (url.endsWith("/api/auth/refresh")) refreshCalls += 1
    return jsonResponse(401, { error: "Authentication required" })
  }

  await assert.rejects(api.apiGet("/api/devices/dev-1/reading"), /session expired/i)
  assert.equal(refreshCalls, 0)
  assert.equal(storage.__raw(SESSION_KEY), null)
})

test("changePassword sends the current and new passwords with the bearer token", async () => {
  const token = accessToken()
  await session.saveSession({
    accessToken: token,
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  })

  let call
  globalThis.fetch = async (url, options = {}) => {
    call = { url, options }
    return jsonResponse(200, { message: "Password changed. Please sign in again." })
  }

  const result = await auth.changePassword("correct-password", "new-password")

  assert.equal(call.url, "https://api.test/api/auth/change-password")
  assert.equal(call.options.method, "POST")
  assert.equal(call.options.headers.authorization, `Bearer ${token}`)
  assert.deepEqual(JSON.parse(call.options.body), {
    currentPassword: "correct-password",
    newPassword: "new-password",
  })
  assert.deepEqual(result, { message: "Password changed. Please sign in again." })
})

test("changePassword surfaces a wrong current password without clearing the session", async () => {
  await session.saveSession({
    accessToken: accessToken(),
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 600_000,
    user: { id: "user-1" },
  })

  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return jsonResponse(401, { error: "Current password is incorrect" })
  }

  await assert.rejects(
    auth.changePassword("wrong-password", "new-password"),
    error => error instanceof auth.AuthError
      && error.status === 401
      && error.message === "Current password is incorrect",
  )

  assert.equal(calls, 1)
  assert.ok(await session.loadSession())
})

test("changePassword fails honestly without a session and makes no request", async () => {
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return jsonResponse(200, {})
  }

  await assert.rejects(
    auth.changePassword("correct-password", "new-password"),
    error => error instanceof auth.AuthError
      && error.status === 401
      && error.message === auth.SESSION_EXPIRED_MESSAGE,
  )

  assert.equal(calls, 0)
})
