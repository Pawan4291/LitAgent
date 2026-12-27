import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { ethers } from 'ethers';
import { useWalletContext } from '../components/WalletContext';
import { sendZkLTC, isValidAddress } from '../services/ethers';
import { STORAGE_KEYS } from '../config/constants';
import { LITVM_CHAIN } from '../config/litvm';

const box = 'p-5 rounded-2xl bg-white/90 border border-slate-200 shadow-sm space-y-3';
const input = 'w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-blue-400';
const button = 'block w-full py-2.5 rounded-xl text-sm font-bold text-white text-center disabled:opacity-50';
const gradient = { background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)' };

export default function Request() {
  const wallet = useWalletContext();
  const [params] = useSearchParams();
  const to = params.get('to') || '';
  const payAmount = params.get('amount') || '';
  const payNote = params.get('note') || '';

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState('');
  const [hash, setHash] = useState('');
  const [busy, setBusy] = useState(false);

  const [waiting, setWaiting] = useState(false);
  const [received, setReceived] = useState('');
  const [notice, setNotice] = useState('');

  // Soundbox: watch the balance and announce when it goes up by the amount
  useEffect(() => {
    if (!waiting || !wallet.account) return;
    const provider = new ethers.JsonRpcProvider(LITVM_CHAIN.rpcUrl);
    const account = wallet.account;
    const started = Date.now();
    let base: bigint | null = null;
    let timer: number;
    let stopped = false;

    const check = async () => {
      try {
        const balance = await provider.getBalance(account);
        if (stopped) return;
        if (base === null) {
          base = balance;
          setNotice('Ready. Ask the payer to scan now.');
        } else if (balance - base >= ethers.parseEther(amount)) {
          setReceived(amount);
          setWaiting(false);
          window.speechSynthesis?.speak(new SpeechSynthesisUtterance(`Received ${amount} L T C`));
          wallet.refreshBalance();
          return;
        }
      } catch {
        if (!stopped) setNotice('Network is slow, still trying...');
      }
      if (Date.now() - started > 300000) {
        setNotice('Stopped after 5 minutes. Check your balance.');
        return setWaiting(false);
      }
      timer = window.setTimeout(check, 5000);
    };
    check();
    return () => { stopped = true; clearTimeout(timer); provider.destroy(); };
  }, [waiting, wallet.account]);

  useEffect(() => { setWaiting(false); setReceived(''); setNotice(''); }, [amount, note, wallet.account]);

  const valid = Number(amount) > 0;
  const link = wallet.account && valid
    ? `${window.location.origin}/request?${new URLSearchParams({ to: wallet.account, amount, note })}`
    : '';

  useEffect(() => {
    setCopied(false);
    if (!link) return setQr('');
    QRCode.toDataURL(link, { width: 320, margin: 2 }).then(setQr);
  }, [link]);

  const pay = async () => {
    const limit = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}').dailyLimit || 1;
    if (Number(payAmount) > limit) return setStatus(`This is above your daily limit of ${limit} zkLTC.`);
    setBusy(true);
    setStatus('Confirm in MetaMask...');
    const result = await sendZkLTC(to, payAmount);
    setStatus(result.success ? '✅ Paid!' : `❌ ${result.error}`);
    if (result.success) { setHash(result.hash); wallet.refreshBalance(); }
    setBusy(false);
  };

  const page = 'max-w-md mx-auto px-4 py-6 pb-28 space-y-4';

  // Someone opened a request link: show the pay screen
  if (to) {
    if (!isValidAddress(to) || !(Number(payAmount) > 0)) return <div className={page}><div className={box}>This payment link is not valid.</div></div>;
    const own = wallet.account?.toLowerCase() === to.toLowerCase();
    const inPhoneBrowser = !(window as any).ethereum && /Android|iPhone|iPad/i.test(navigator.userAgent);
    return (
      <div className={page}>
        <div className={box}>
          <h1 className="text-xl font-black text-slate-800">Payment request</h1>
          <p className="text-3xl font-black text-blue-600">{payAmount} zkLTC</p>
          {payNote && <p className="text-sm text-slate-600">{payNote}</p>}
          <p className="text-xs text-slate-400">To (check this address)</p>
          <p className="text-xs font-mono break-all">{to}</p>
          {inPhoneBrowser ? (
            <a className={button} style={gradient} href={`https://metamask.app.link/dapp/${window.location.host}${window.location.pathname}${window.location.search}`}>Open in MetaMask app</a>
          ) : !wallet.isConnected ? (
            <button className={button} style={gradient} onClick={wallet.connect}>Connect wallet</button>
          ) : own ? (
            <p className="text-sm text-slate-500">This is your own request. Share the link with the payer.</p>
          ) : !hash && (
            <button className={button} style={gradient} onClick={pay} disabled={busy}>Pay now</button>
          )}
          {status && <p className="text-sm text-slate-600 break-all">{status}</p>}
          {hash && <a className="text-sm text-blue-600 font-semibold" href={`${LITVM_CHAIN.explorerUrl}/tx/${hash}`} target="_blank" rel="noreferrer">View on explorer</a>}
        </div>
      </div>
    );
  }

  return (
    <div className={page}>
      <div className={box}>
        <h1 className="text-xl font-black text-slate-800">Request payment by QR</h1>
        {!wallet.isConnected ? (
          <button className={button} style={gradient} onClick={wallet.connect}>Connect wallet</button>
        ) : (
          <>
            <input className={input} type="number" min="0" step="any" placeholder="Amount in zkLTC" value={amount} onChange={e => setAmount(e.target.value)} />
            <input className={input} maxLength={80} placeholder="Note (optional)" value={note} onChange={e => setNote(e.target.value)} />
            {received && (
              <div className="p-6 rounded-2xl bg-green-500 text-white text-center">
                <p className="text-5xl">✅</p>
                <p className="text-2xl font-black">{received} zkLTC</p>
                <p className="font-semibold">Payment received</p>
                <button className="mt-3 text-sm underline" onClick={() => setReceived('')}>Next payment</button>
              </div>
            )}
            {qr && link && !received && (
              <>
                <img src={qr} alt="Payment QR code" className="mx-auto w-64" />
                <button className={button} style={gradient} onClick={() => { setNotice('Getting ready...'); setWaiting(!waiting); }}>
                  {waiting ? 'Stop waiting' : '🔊 Wait for payment'}
                </button>
                {notice && <p className="text-center text-sm text-slate-500">{notice}</p>}
                <button className={button} style={gradient} onClick={() => { navigator.clipboard.writeText(link); setCopied(true); }}>{copied ? 'Link copied' : 'Copy link'}</button>
                <a className="block text-center text-sm text-blue-600 font-semibold" href={qr} download="litagent-request.png">Download QR</a>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}