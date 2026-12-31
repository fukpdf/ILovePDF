// Security email alerts through the Resend HTTP API. Off until RESEND_API_KEY and MAIL_FROM are set.
// Messages never contain passwords, codes or keys.
export const mailReady = env => !!(env.RESEND_API_KEY && env.MAIL_FROM);
export async function send(env, to, what) {
  if (!mailReady(env)) return;
  try {
    const r = await fetch(env.MAIL_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject: 'ILovePDF Admin security alert: ' + what,
        text: `${what}\nTime (UTC): ${new Date().toISOString()}\n\nIf this was not you, sign in, change your password and remove unknown devices, or contact your Super Admin.` })
    });
    if (!r.ok) console.error('mail failed', r.status);
  } catch (e) { console.error('mail failed', e.message); }
}
