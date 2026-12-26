import { getContacts } from './contacts';

// Records until 2 seconds of silence, then returns the text from Groq Whisper
export async function startVoice(onDone: (text: string, error?: string) => void, onLive?: (text: string) => void): Promise<() => void> {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const preview = SR ? new SR() : null;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const chunks: Blob[] = [];
  const started = Date.now();
  let lastSound = started;
  let heard = false;

  const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };

  const timer = window.setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    const volume = Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);
    const now = Date.now();
    if (volume > 0.02) { heard = true; lastSound = now; }
    if ((heard && now - lastSound > 2000) || (!heard && now - started > 6000) || now - started > 20000) stop();
  }, 100);

  recorder.ondataavailable = e => chunks.push(e.data);
  recorder.onstop = async () => {
    clearInterval(timer);
    if (preview) { preview.onresult = null; preview.abort(); }
    stream.getTracks().forEach(t => t.stop());
    context.close();
    if (!heard) return onDone('', "I didn't hear anything.");
    try {
      const blob = new Blob(chunks, { type: recorder.mimeType });
      const audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      const names = getContacts().map(c => c.name).join(', ');
      const hint = `Wallet command. Send 0.001 zkLTC to ${names || 'a contact'}. What is my balance?`;
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio, mime: blob.type, hint }),
      });
      const data = await res.json();
      if (!res.ok) return onDone('', data.error);
      onDone(data.text.trim());
    } catch {
      onDone('', 'Voice input failed. Please try again.');
    }
  };

  recorder.start();
  if (preview) {
    preview.continuous = true;
    preview.interimResults = true;
    preview.onresult = (e: any) => onLive?.(Array.from(e.results).map((r: any) => r[0].transcript).join(''));
    preview.start();
  }
  return stop;
}