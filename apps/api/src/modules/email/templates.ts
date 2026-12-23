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

/** A row in the receipt's items table. */
export interface ReceiptItem {
  name: string;
  variant: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

const row = (label: string, value: string, bold = false) =>
  `<tr><td style="padding:4px 0;color:#9aa3bf;">${label}</td><td style="padding:4px 0;text-align:right;${bold ? 'font-weight:700;color:#ffffff;' : ''}">${esc(value)}</td></tr>`;

/**
 * Dedicated order-confirmation email (BubbleGun branding). Sent once per order
 * after the backend has verified payment — separate from the payment receipt.
 */
export function orderConfirmationEmailTemplate(args: {
  firstName: string;
  orderNumber: string;
  orderDate: string;
  paymentMethod: string;
  paymentStatus: string;
  items: ReceiptItem[];
  subtotal: string;
  discountTotal: string;
  deliveryFee: string;
  total: string;
  amountPaid: string;
  balanceDue: string;
  deliveryMethod: string;
  recipientName: string;
  phone: string;
  addressLines: string[];
  deliveryEstimate?: string;
  orderUrl: string;
  shopUrl: string;
}) {
  const items = args.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-top:1px solid #222a45;">${i.quantity} × ${esc(i.name)} <span style="color:#9aa3bf;">(${esc(i.variant)})</span></td><td style="padding:6px 0;border-top:1px solid #222a45;text-align:right;">${esc(i.lineTotal)}</td></tr>`,
    )
    .join('');
  const address = args.addressLines.map((l) => esc(l)).join('<br/>');
  return {
    subject: `Order confirmed — BubbleGun Order ${args.orderNumber}`,
    html: `<!doctype html>
<html><body style="margin:0;padding:0;background:${BG};font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="text-align:center;margin-bottom:24px;">
      <span style="font-size:24px;font-weight:800;color:${BRAND};">BubbleGun</span>
    </div>
    <div style="background:${CARD};border-radius:12px;padding:28px;color:#e8ecf8;">
      <h1 style="margin:0 0 16px;font-size:20px;color:#ffffff;">Your order is confirmed</h1>
      ${p(`Hi ${esc(args.firstName)},`)}
      <p style="margin:0 0 16px;"><span style="background:#16a34a33;color:#4ade80;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;">ORDER CONFIRMED</span></p>
      ${p(`Great news — your BubbleGun order <strong>${esc(args.orderNumber)}</strong> is confirmed and we're getting it ready for you.`)}
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:8px;">
        ${row('Order', args.orderNumber)}
        ${row('Date', args.orderDate)}
        ${row('Payment method', args.paymentMethod)}
        ${row('Payment status', args.paymentStatus)}
      </table>
      <table style="width:100%;border-collapse:collapse;font-size:14px;">${items}</table>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:8px;">
        ${row('Subtotal', args.subtotal)}
        ${args.discountTotal !== '₦0.00' ? row('Discount', `-${args.discountTotal}`) : ''}
        ${row('Delivery', args.deliveryFee)}
        ${row('Total', args.total, true)}
        ${row('Amount received', args.amountPaid)}
        ${args.balanceDue !== '₦0.00' ? row('Balance due', args.balanceDue, true) : ''}
      </table>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:16px;">
        <tr><td style="padding:4px 0;color:#9aa3bf;vertical-align:top;">${esc(args.deliveryMethod)} to</td>
        <td style="padding:4px 0;text-align:right;">${esc(args.recipientName)}<br/>${esc(args.phone)}<br/>${address}${args.deliveryEstimate ? `<br/><span style="color:#9aa3bf;">Est. ${esc(args.deliveryEstimate)}</span>` : ''}</td></tr>
      </table>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:16px;">
        <tr><td style="padding:4px 0;color:#9aa3bf;vertical-align:top;">Delivery personnel</td>
        <td style="padding:4px 0;text-align:right;">Mr Femi Okpanachi<br/><a href="tel:09149302378" style="color:${BRAND};text-decoration:none;">0914-930-2378</a></td></tr>
      </table>
      ${p('What happens next: we pack your order, dispatch it, and email you at every step until it arrives.')}
      ${btn(args.orderUrl, 'View order')}
      ${small(`You can keep shopping at <a href="${esc(args.shopUrl)}" style="color:${BRAND};">bubblegun.shop</a>. Questions about your order? Reply to this email and we'll help.`)}
    </div>
    <p style="text-align:center;color:#6b7288;font-size:12px;margin-top:24px;">
      BubbleGun — Wholesale Prices. Unlimited Fun.
    </p>
  </div>
</body></html>`,
  };
}

/**
 * Full order receipt — used for the payment-pending (order placed) and
 * payment-received (verified) emails. All monetary values arrive pre-formatted.
 */
export function orderReceiptEmailTemplate(args: {
  firstName: string;
  mode: 'PENDING' | 'CONFIRMED';
  orderNumber: string;
  orderDate: string;
  paymentMethod: string;
  items: ReceiptItem[];
  subtotal: string;
  discountTotal: string;
  deliveryFee: string;
  total: string;
  amountPaid: string;
  balanceDue: string;
  recipientName: string;
  phone: string;
  addressLines: string[];
  deliveryEstimate?: string;
  orderUrl: string;
  payUrl?: string;
}) {
  const confirmed = args.mode === 'CONFIRMED';
  const title = confirmed ? 'Payment received' : 'Order received — payment pending';
  const subject = `Your BubbleRush Order ${args.orderNumber} — ${confirmed ? 'Payment Received' : 'Payment Pending'}`;
  const badge = `<p style="margin:0 0 16px;"><span style="background:${confirmed ? '#16a34a33' : '#f59e0b33'};color:${confirmed ? '#4ade80' : '#fbbf24'};padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;">${confirmed ? 'PAYMENT RECEIVED' : 'AWAITING PAYMENT'}</span></p>`;
  const items = args.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-top:1px solid #222a45;">${i.quantity} × ${esc(i.name)} <span style="color:#9aa3bf;">(${esc(i.variant)})</span></td><td style="padding:6px 0;border-top:1px solid #222a45;text-align:right;">${esc(i.lineTotal)}</td></tr>`,
    )
    .join('');
  const address = args.addressLines.map((l) => esc(l)).join('<br/>');
  return {
    subject,
    html: shell(
      title,
      p(`Hi ${esc(args.firstName)},`) +
        badge +
        p(
          confirmed
            ? `Thank you — we've received your payment for order <strong>${esc(args.orderNumber)}</strong>.`
            : `Thank you — order <strong>${esc(args.orderNumber)}</strong> is reserved for you. Complete payment to confirm it.`,
        ) +
        `<table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:8px;">
          ${row('Order', args.orderNumber)}
          ${row('Date', args.orderDate)}
          ${row('Payment method', args.paymentMethod)}
          ${row('Payment status', confirmed ? 'Paid' : 'Pending')}
        </table>` +
        `<table style="width:100%;border-collapse:collapse;font-size:14px;">${items}</table>` +
        `<table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:8px;">
          ${row('Subtotal', args.subtotal)}
          ${args.discountTotal !== '₦0.00' ? row('Discount', `-${args.discountTotal}`) : ''}
          ${row('Delivery', args.deliveryFee)}
          ${row('Total', args.total, true)}
          ${row('Amount received', args.amountPaid)}
          ${args.balanceDue !== '₦0.00' ? row('Balance due', args.balanceDue, true) : ''}
        </table>` +
        `<table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:16px;">
          <tr><td style="padding:4px 0;color:#9aa3bf;vertical-align:top;">Deliver to</td>
          <td style="padding:4px 0;text-align:right;">${esc(args.recipientName)}<br/>${esc(args.phone)}<br/>${address}${args.deliveryEstimate ? `<br/><span style="color:#9aa3bf;">Est. ${esc(args.deliveryEstimate)}</span>` : ''}</td></tr>
          <tr><td style="padding:4px 0;color:#9aa3bf;vertical-align:top;">Delivery personnel</td>
          <td style="padding:4px 0;text-align:right;">Mr Femi Okpanachi<br/><a href="tel:09149302378" style="color:${BRAND};text-decoration:none;">0914-930-2378</a></td></tr>
        </table>` +
        (confirmed
          ? p('We’ll email you as your order is prepared, dispatched and delivered.')
          : '') +
        btn(args.orderUrl, 'View order') +
        (!confirmed && args.payUrl ? btn(args.payUrl, 'Complete payment') : '') +
        small(
          confirmed
            ? 'Questions about your order? Reply to this email and we’ll help.'
            : 'Your order is held until the payment session expires. If you were already charged, the order will confirm automatically — do not pay again.',
        ),
    ),
  };
}
