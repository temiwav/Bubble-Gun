/** Branded HTML email templates. All content is dynamic — no example data. */

const BRAND = '#00d4ff';
const BG = '#0b1020';
const CARD = '#141b34';

function shell(title: string, bodyHtml: string) {
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:${BG};font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="text-align:center;margin-bottom:24px;">
      <span style="font-size:24px;font-weight:800;color:${BRAND};">BubbleRush</span>
    </div>
    <div style="background:${CARD};border-radius:12px;padding:28px;color:#e8ecf8;">
      <h1 style="margin:0 0 16px;font-size:20px;color:#ffffff;">${title}</h1>
      ${bodyHtml}
    </div>
    <p style="text-align:center;color:#6b7288;font-size:12px;margin-top:24px;">
      BubbleRush — Wholesale Prices. Unlimited Fun.
    </p>
  </div>
</body></html>`;
}

const p = (text: string) => `<p style="margin:0 0 14px;line-height:1.5;">${text}</p>`;
const btn = (url: string, label: string) =>
  `<p style="text-align:center;margin:24px 0;"><a href="${url}" style="background:${BRAND};color:${BG};text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:700;display:inline-block;">${label}</a></p>`;
const small = (text: string) => `<p style="color:#9aa3bf;font-size:12px;line-height:1.5;">${text}</p>`;
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function verifyEmailTemplate(args: { firstName: string; verifyUrl: string }) {
  return {
    subject: 'Verify your BubbleRush email',
    html: shell(
      'Confirm your email address',
      p(`Hi ${esc(args.firstName)},`) +
        p('Welcome to BubbleRush! Please confirm your email address to activate your account.') +
        btn(args.verifyUrl, 'Verify email') +
        small('This link expires in 24 hours. If you did not create an account, ignore this email.'),
    ),
  };
}

export function passwordResetTemplate(args: { firstName: string; resetUrl: string }) {
  return {
    subject: 'Reset your BubbleRush password',
    html: shell(
      'Password reset request',
      p(`Hi ${esc(args.firstName)},`) +
        p('We received a request to reset your password. Click below to choose a new one.') +
        btn(args.resetUrl, 'Reset password') +
        small('This link expires in 1 hour. If you did not request a reset, ignore this email — your password stays unchanged.'),
    ),
  };
}

export function orderEmailTemplate(args: {
  firstName: string;
  title: string;
  orderNumber: string;
  detail?: string;
  orderUrl?: string;
}) {
  return {
    subject: `${args.title} — Order ${args.orderNumber}`,
    html: shell(
      args.title,
      p(`Hi ${esc(args.firstName)},`) +
        p(`Update for your order <strong>${esc(args.orderNumber)}</strong>.`) +
        (args.detail ? p(esc(args.detail)) : '') +
        (args.orderUrl ? btn(args.orderUrl, 'View order') : ''),
    ),
  };
}
