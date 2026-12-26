import { apiUrl, getStoredToken } from './api';
function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const buffer = new ArrayBuffer(rawData.length);
    const outputArray = new Uint8Array(buffer);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return buffer;
}
export interface EnablePushResult {
    ok: boolean;
    message: string;
}
export async function enableWicketAlerts(): Promise<EnablePushResult> {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return { ok: false, message: 'Push notifications are not supported in this browser.' };
    }
    const keyRes = await fetch(apiUrl('/api/push/public-key'));
    const keyData = (await keyRes.json().catch(() => ({}))) as {
        enabled?: boolean;
        publicKey?: string | null;
    };
    if (!keyData.enabled || !keyData.publicKey) {
        return {
            ok: false,
            message: 'Wicket Push not configured yet — add VAPID keys in .env to activate.',
        };
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
        return { ok: false, message: 'Notification permission denied.' };
    }
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
        });
    }
    const token = getStoredToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token)
        headers.Authorization = `Bearer ${token}`;
    const saveRes = await fetch(apiUrl('/api/push/subscribe'), {
        method: 'POST',
        headers,
        body: JSON.stringify(subscription.toJSON()),
    });
    if (!saveRes.ok) {
        return { ok: false, message: 'Failed to save push subscription.' };
    }
    return { ok: true, message: 'Wicket alerts enabled!' };
}
export async function isWicketAlertsEnabled(): Promise<boolean> {
    if (!('serviceWorker' in navigator) || !('PushManager' in window))
        return false;
    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        return subscription !== null;
    }
    catch {
        return false;
    }
}
export async function disableWicketAlerts(): Promise<EnablePushResult> {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return { ok: true, message: 'Wicket alerts turned off.' };
    }
    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
            await fetch(apiUrl('/api/push/subscribe'), {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ endpoint: subscription.endpoint }),
            }).catch(() => { });
            await subscription.unsubscribe();
        }
        return { ok: true, message: 'Wicket alerts turned off.' };
    }
    catch {
        return { ok: false, message: 'Failed to turn off wicket alerts.' };
    }
}
