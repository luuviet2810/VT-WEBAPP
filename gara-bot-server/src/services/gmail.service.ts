import { config } from '../config/index.js';

export interface SendInvitationEmailInput {
  to: string;
  siteName: string;
  inviteUrl: string;
  expiresHours: number;
}

export type EmailDeliveryResult =
  | { status: 'sent'; sender: string; messageId?: string }
  | { status: 'manual'; reason: 'not_configured' }
  | { status: 'failed'; sender: string; error: string };

function getGmailOAuthConfig() {
  const clientId = (process.env.GMAIL_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GMAIL_OAUTH_CLIENT_SECRET || '').trim();
  const refreshToken = (process.env.GMAIL_OAUTH_REFRESH_TOKEN || '').trim();
  const sender = (process.env.GMAIL_SENDER_EMAIL || 'luuviet2810@gmail.com').trim();
  if (!clientId || !clientSecret || !refreshToken) {
    return null;
  }
  return { clientId, clientSecret, refreshToken, sender };
}

export function isGmailOAuthConfigured(): boolean {
  return getGmailOAuthConfig() !== null;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeSubject(subject: string): string {
  const bytes = new TextEncoder().encode(subject);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildInvitationUrl(invitePath: string): string {
  const baseUrl = (
    process.env.ADMIN_WEB_URL ||
    config.frontendUrl ||
    'https://admin-vtauto.vercel.app'
  ).replace(/\/+$/, '');
  return `${baseUrl}${invitePath}`;
}

export async function sendPartnerInvitationEmail(
  input: SendInvitationEmailInput,
): Promise<EmailDeliveryResult> {
  const oauth = getGmailOAuthConfig();
  if (!oauth) {
    return { status: 'manual', reason: 'not_configured' };
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error('gmail_timeout')), 12000);
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: oauth.clientId,
        client_secret: oauth.clientSecret,
        refresh_token: oauth.refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
      signal: ac.signal,
    });
    if (!tokenRes.ok) {
      return { status: 'failed', sender: oauth.sender, error: `oauth_token_http_${tokenRes.status}` };
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return { status: 'failed', sender: oauth.sender, error: 'oauth_missing_access_token' };
    }

    const safeSite = escapeHtml(input.siteName);
    const safeUrl = escapeHtml(input.inviteUrl);
    const subject = `Lời mời quản lý website đối tác: ${input.siteName}`;
    const htmlBody = [
      '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">',
      `<h2 style="margin-bottom:8px">Lời mời quản lý website ${safeSite}</h2>`,
      `<p>Bạn được mời làm người quản lý thương hiệu cho website <strong>${safeSite}</strong>.</p>`,
      '<p>Nhấn vào liên kết một lần bên dưới để kích hoạt tài khoản đối tác và truy cập cổng quản lý:</p>',
      `<p style="margin:20px 0"><a href="${safeUrl}" style="display:inline-block;background:#1f59a8;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Kích hoạt tài khoản đối tác</a></p>`,
      `<p style="font-size:12px;color:#475569">Liên kết có hiệu lực trong ${input.expiresHours} giờ. Nếu nút không hoạt động, hãy sao chép đường dẫn sau:<br/>${safeUrl}</p>`,
      '</div>',
    ].join('');

    const rawMime = [
      `From: ${oauth.sender}`,
      `To: ${input.to}`,
      `Subject: ${encodeMimeSubject(subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      '',
      htmlBody,
    ].join('\r\n');

    const sendRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: toBase64Url(rawMime) }),
      signal: ac.signal,
    });
    if (!sendRes.ok) {
      return { status: 'failed', sender: oauth.sender, error: `gmail_send_http_${sendRes.status}` };
    }
    const sendJson = (await sendRes.json()) as { id?: string };
    return { status: 'sent', sender: oauth.sender, messageId: sendJson.id };
  } catch (err) {
    return {
      status: 'failed',
      sender: oauth.sender,
      error: err instanceof Error ? err.message : 'gmail_send_failed',
    };
  } finally {
    clearTimeout(timer);
  }
}
