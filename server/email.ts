/** Sends mail through Resend (https://resend.com). Off until both its key and a sender address are set. */
export const canSendEmail = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)

async function send(to: string, subject: string, text: string, html: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text, html }),
  })
  // The answer can repeat the address, so only the status is logged.
  if (!res.ok) throw new Error(`Resend answered ${res.status}`)
}

/** `link` is ours: the site's address and a token of letters and digits, so it needs no escaping. */
export const sendPasswordReset = (to: string, link: string) =>
  send(
    to,
    "Reset your Travel Easy password",
    `Choose a new password here:\n${link}\n\nThe link works for one hour. If you didn't ask for this, ignore this email.`,
    `<p>Choose a new password for Travel Easy.</p><p><a href="${link}">Reset password</a></p><p>The link works for one hour. If you didn't ask for this, ignore this email.</p>`,
  )
