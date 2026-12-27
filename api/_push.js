// Shared helper. The underscore stops Vercel counting this as a function.
import webpush from 'web-push';

const redis = async (path, body) => {
  const r = await fetch(`${process.env.UPSTASH_REDIS_REST_URL}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}` },
    body,
  });
  return (await r.json()).result;
};

export const getPush = async (owner) => {
  const raw = await redis(`get/push:${owner}`);
  return raw ? JSON.parse(raw) : null;
};
export const savePush = (owner, sub) => redis(`set/push:${owner}`, JSON.stringify(sub));
export const removePush = (owner) => redis(`del/push:${owner}`);

export async function sendPush(owner, text) {
  try {
    const sub = await getPush(owner);
    if (!sub) return false;
    webpush.setVapidDetails('mailto:notifications@litagent.online', process.env.VITE_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    await webpush.sendNotification(sub, JSON.stringify({ title: 'LitAgent', body: text }));
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) await removePush(owner); // expired
    console.error('Push send error:', e.statusCode || e.message);
    return false;
  }
}