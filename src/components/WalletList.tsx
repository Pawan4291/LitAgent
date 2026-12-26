import { useEffect, useState } from 'react';
import { getBalance, truncateAddress } from '../services/ethers';

interface Saved { address: string; name: string; }
const KEY = 'litagent_wallets';

function load(): Saved[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}

export default function WalletList({ account }: { account: string }) {
  const [wallets, setWallets] = useState<Saved[]>(load);
  const [balances, setBalances] = useState<Record<string, string>>({});

  const save = (list: Saved[]) => {
    setWallets(list);
    localStorage.setItem(KEY, JSON.stringify(list));
  };

  useEffect(() => {
    const list = load();
    if (!list.some(w => w.address.toLowerCase() === account.toLowerCase())) {
      list.push({ address: account, name: `Wallet ${list.length + 1}` });
      save(list);
    }
    list.forEach(async w => {
      const bal = await getBalance(w.address);
      setBalances(prev => ({ ...prev, [w.address]: bal }));
    });
  }, [account]);

  const rename = (address: string) => {
    const name = window.prompt('Wallet name')?.trim();
    if (name) save(wallets.map(w => (w.address === address ? { ...w, name } : w)));
  };

  const addAccount = async () => {
    try {
      await window.ethereum.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] });
    } catch {}
  };

  return (
    <div className="p-2 border-b border-slate-100 max-h-48 overflow-y-auto">
      {wallets.map(w => {
        const active = w.address.toLowerCase() === account.toLowerCase();
        return (
          <div key={w.address} className={`flex items-center justify-between px-3 py-1.5 rounded-xl ${active ? 'bg-blue-50' : ''}`}>
            <button onClick={() => rename(w.address)} title="Click to rename" className="text-left">
              <p className="text-sm font-medium text-slate-700">{w.name}{active && ' (active)'}</p>
              <p className="text-xs font-mono text-slate-400">{truncateAddress(w.address)}</p>
            </button>
            <p className="text-xs font-semibold text-slate-600">{parseFloat(balances[w.address] || '0').toFixed(4)}</p>
          </div>
        );
      })}
      <button onClick={addAccount} className="w-full text-left px-3 py-2 text-sm font-medium text-blue-600">
        + Connect another account
      </button>
    </div>
  );
}