// One function for both chat and voice, so the Groq key stays on the server
const GROQ = 'https://api.groq.com/openai/v1';

async function tooMany(ip) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return false;
  try {
    const key = `ratelimit:ai:${ip}:${Math.floor(Date.now() / 60000)}`;
    const r = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify([['INCR', key], ['EXPIRE', key, 120]]),
    });
    const data = await r.json();
    return data[0].result > 20; // 20 requests per minute per IP
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(500).json({ error: 'AI is not configured yet.' });

  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const busy = 'LitAgent is busy right now. Please wait a minute and try again.';
  if (await tooMany(ip)) return res.status(429).json({ error: busy });

  const { prompt, audio, mime, hint, maxTokens } = req.body || {};
  try {
    let r;
    if (audio) {
      if (audio.length > 2_000_000) return res.status(413).json({ error: 'Recording is too long.' });
      const type = String(mime || 'audio/webm').split(';')[0];
      const form = new FormData();
      form.append('file', new Blob([Buffer.from(audio, 'base64')], { type }), `voice.${type.includes('mp4') ? 'mp4' : 'webm'}`);
      form.append('model', 'whisper-large-v3-turbo');
      form.append('language', 'en');
      form.append('prompt', String(hint || '').slice(0, 600));
      r = await fetch(`${GROQ}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
    } else {
      if (typeof prompt !== 'string' || !prompt || prompt.length > 12000) return res.status(400).json({ error: 'Message is empty or too long.' });
      r = await fetch(`${GROQ}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          max_tokens: Math.min(Number(maxTokens) || 1024, 1024),
          messages: [{ role: 'user', content: prompt }],
        }),
      });
    }

    const data = await r.json();
    if (r.status === 429) return res.status(429).json({ error: busy });
    if (!r.ok) {
      console.error('Groq error', r.status, data.error?.message);
      return res.status(502).json({ error: 'AI service error. Please try again.' });
    }
    return res.status(200).json({ text: audio ? data.text || '' : data.choices?.[0]?.message?.content || '{}' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'AI request failed. Please try again.' });
  }
}