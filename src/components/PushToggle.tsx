import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { useWalletContext } from './WalletContext';

const toBytes = (key: string) => {
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
};

export default function PushToggle() {
  const { account } = useWalletContext();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  useEffect(() => {
    if (!supported || !account) return;
    navigator.serviceWorker.ready
      .then(reg => reg.pushManager.getSubscription())
      .then(sub => setOn(!!sub && localStorage.getItem('litagent_push') === account.toLowerCase()));
  }, [account]);

  const save = async (push: PushSubscription | null) => {
    const res = await fetch('/api/notifications/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ owner: account, push }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Could not save.');
    return data;
  };

  const toggle = async () => {
    setBusy(true);
    setStatus('');
    try {
      const reg = await navigator.serviceWorker.ready;
      if (on) {
        await save(null);
        await (await reg.pushManager.getSubscription())?.unsubscribe();
        localStorage.removeItem('litagent_push');
        setOn(false);
      } else {
        if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked in your browser settings.');
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
        const data = await save(sub);
        localStorage.setItem('litagent_push', account!.toLowerCase());
        setOn(true);
        setStatus(data.tested ? 'Enabled. A test notification was sent.' : 'Saved, but the test notification failed.');
      }
    } catch (e: any) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-5 rounded-3xl bg-white/90 border border-slate-200 shadow-sm space-y-2">
      <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2"><Bell className="w-4 h-4 text-blue-600" /> Browser notifications</h2>
      <p className="text-xs text-slate-500">Reminder and low balance alerts on this device. Checked every 2 hours.</p>
      {!supported ? <p className="text-xs text-slate-400">Not supported here. On iPhone, add LitAgent to your home screen first.</p>
        : !key ? <p className="text-xs text-slate-400">Not configured yet.</p>
        : !account ? <p className="text-xs text-slate-400">Connect your wallet first.</p>
        : <button onClick={toggle} disabled={busy} className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold disabled:opacity-50">{on ? 'Turn off' : 'Turn on'}</button>}
      {status && <p className="text-xs text-slate-600">{status}</p>}
    </div>
  );
}