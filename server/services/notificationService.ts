import { fetchWithTimeoutAndRetry } from './cacheAndRateLimit.ts';

export interface AlertDispatchPayload {
  recipientEmail: string;
  route: string;
  travelDate: string;
  observedPrice: number;
  targetPrice: number;
  currency: string;
  airline: string;
}

const recentNotifications: Array<{
  id: string;
  timestamp: string;
  route: string;
  channel: 'in_app' | 'email_webhook';
  delivered: boolean;
  summary: string;
}> = [];

export async function dispatchPriceDropEmailIfConfigured(
  payload: AlertDispatchPayload
): Promise<{ emailSent: boolean; detail: string }> {
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
  const summary = `${payload.route} (${payload.travelDate}) dropped to ${payload.currency} ${payload.observedPrice.toLocaleString()} on ${payload.airline}`;

  if (!webhookUrl) {
    recentNotifications.unshift({
      id: `notif-${Date.now()}`,
      timestamp: new Date().toISOString(),
      route: payload.route,
      channel: 'in_app',
      delivered: true,
      summary,
    });
    if (recentNotifications.length > 50) recentNotifications.length = 50;

    return {
      emailSent: false,
      detail: 'Recorded in-app & browser notification (EMAIL_WEBHOOK_URL not configured).',
    };
  }

  try {
    const parsed = new URL(webhookUrl);
    if (parsed.protocol !== 'https:') {
      return { emailSent: false, detail: 'Email webhook must use HTTPS.' };
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.EMAIL_WEBHOOK_TOKEN?.trim()) {
      headers.Authorization = `Bearer ${process.env.EMAIL_WEBHOOK_TOKEN.trim()}`;
    }

    const res = await fetchWithTimeoutAndRetry(
      webhookUrl,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to: payload.recipientEmail,
          subject: `MyTrip Price Drop: ${payload.route} now ${payload.currency} ${payload.observedPrice.toLocaleString()}`,
          ...payload,
        }),
      },
      5000,
      1
    );

    recentNotifications.unshift({
      id: `notif-${Date.now()}`,
      timestamp: new Date().toISOString(),
      route: payload.route,
      channel: 'email_webhook',
      delivered: res.ok,
      summary,
    });
    if (recentNotifications.length > 50) recentNotifications.length = 50;

    return {
      emailSent: res.ok,
      detail: res.ok ? 'Email webhook delivered.' : `Email webhook failed (${res.status}).`,
    };
  } catch (err) {
    return {
      emailSent: false,
      detail: err instanceof Error ? err.message : 'Email dispatch error',
    };
  }
}

export function getRecentNotificationDispatchLogs() {
  return recentNotifications.slice(0, 30);
}
