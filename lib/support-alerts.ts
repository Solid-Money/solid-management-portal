/**
 * How the inbox gets an agent's attention when a case needs a human: a
 * browser notification while the tab is in the background, for agents who
 * turned alerts on. It carries no customer content (the socket event has none
 * to give) and the admin plays no sound of its own.
 */

export type SupportNotificationPermission = NotificationPermission | "unsupported";

export function supportNotificationPermission(): SupportNotificationPermission {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function requestSupportNotifications(): Promise<SupportNotificationPermission> {
  if (supportNotificationPermission() === "unsupported") return "unsupported";
  return Notification.requestPermission();
}

/** A notification when the tab is not in front; clicking it opens the case. */
export function notifySupportAgent(input: {
  title: string;
  body: string;
  conversationId: string;
}): void {
  if (supportNotificationPermission() !== "granted") return;
  if (typeof document !== "undefined" && document.visibilityState === "visible") return;
  try {
    const notification = new Notification(input.title, {
      body: input.body,
      tag: `support-${input.conversationId}`,
    });
    notification.onclick = () => {
      window.focus();
      window.location.assign(`/support?c=${input.conversationId}`);
      notification.close();
    };
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}
