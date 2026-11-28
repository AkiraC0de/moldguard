import assert from "node:assert/strict"
import { test } from "node:test"
import { buildPasswordResetEmail, buildSignupOtpEmail } from "./authEmailTemplates.js"

for (const [name, build] of [
  ["signup", buildSignupOtpEmail],
  ["password reset", buildPasswordResetEmail],
] as const) {
  test(`${name} email has branded HTML and plain-text fallback`, () => {
    const email = build("123456")

    assert.equal(typeof email.text, "string")
    assert.equal(typeof email.html, "string")
    assert.match(email.html ?? "", /MOLDGUARD/)
    assert.match(email.html ?? "", /123456/)
    assert.match(email.html ?? "", /#123A68/)
    assert.match(email.html ?? "", /#2452D8/)
    assert.doesNotMatch(email.html ?? "", /<img\b/i)
    assert.doesNotMatch(email.html ?? "", /https?:\/\//i)
  })
}

test("HTML escapes untrusted code text", () => {
  const email = buildSignupOtpEmail("<script>")
  assert.equal(email.html.includes("<script>"), false)
  assert.equal(email.html.includes("&lt;script&gt;"), true)
})
