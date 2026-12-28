import { useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { useWalletContext } from '../components/WalletContext';
import { getBalance, getBuyerEscrows, getSellerEscrows, getOnChainJobs, getOnChainHistory, truncateAddress } from '../services/ethers';
import { getBulkLogsBySender, getBulkLogsByRecipient } from '../services/bulkLog';
import { getSplitsByCreator, getSplitsForRecipient } from '../services/splitRequest';

const card = 'p-4 rounded-2xl bg-white/90 border border-slate-200 shadow-sm';
const eth = (v: bigint) => Number(ethers.formatEther(v));
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const fmt = (n: number) => `${n.toFixed(6)} zkLTC`;

interface Data {
  wallets: { name: string; address: string; balance: number }[];
  locked: [string, number][];
  sent: [string, number][];
  received: [string, number][];
}

async function load(account: string): Promise<Data> {
  const me = account.toLowerCase();
  let saved: { name: string; address: string }[] = [];
  try { saved = JSON.parse(localStorage.getItem('litagent_wallets') || '[]'); } catch {}
  if (!saved.some(w => w.address.toLowerCase() === me)) saved.push({ name: 'Current wallet', address: account });

  const wallets = [];
  for (const w of saved) wallets.push({ ...w, balance: Number(await getBalance(w.address)) });

  const [bought, sold, jobs, runs, bulkOut, bulkIn, myRequests, toPay] = await Promise.all([
    getBuyerEscrows(account), getSellerEscrows(account), getOnChainJobs(account), getOnChainHistory(account),
    getBulkLogsBySender(account), getBulkLogsByRecipient(account), getSplitsByCreator(account), getSplitsForRecipient(account),
  ]);
  const mine = (address: string) => address.toLowerCase() === me;

  return {
    wallets,
    locked: [
      ['In escrow (pending)', sum(Array.from(bought).filter((e: any) => Number(e.status) === 0).map((e: any) => eth(e.amount)))],
      ['In scheduled payments', sum(Array.from(jobs).filter((j: any) => j.active).map((j: any) => eth(BigInt(j.amount) * (BigInt(j.maxCycles) - BigInt(j.executedCycles)))))],
    ],
    sent: [
      ['Bulk and batch', sum(bulkOut.flatMap(b => b.recipients.map(r => Number(r.amount))))],
      ['Splits paid', sum(toPay.flatMap(s => s.recipients.filter(r => r.paid && mine(r.address)).map(r => Number(r.amount))))],
      ['Scheduled runs', sum(Array.from(runs).filter((r: any) => r.success).map((r: any) => eth(r.amount)))],
      ['Escrows released', sum(Array.from(bought).filter((e: any) => Number(e.status) === 1).map((e: any) => eth(e.amount)))],
    ],
    received: [
      ['Bulk and batch', sum(bulkIn.flatMap(b => b.recipients.filter(r => mine(r.address)).map(r => Number(r.amount))))],
      ['Splits collected', sum(myRequests.flatMap(s => s.recipients.filter(r => r.paid).map(r => Number(r.amount))))],
      ['Escrows released to you', sum(Array.from(sold).filter((e: any) => Number(e.status) === 1).map((e: any) => eth(e.amount)))],
    ],
  };
}

function Group({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(...rows.map(r => r[1]), 0);
  return (
    <div className={`${card} space-y-2`}>
      <div className="flex justify-between text-sm font-bold text-slate-800"><span>{title}</span><span>{fmt(sum(rows.map(r => r[1])))}</span></div>
      {rows.map(([label, value]) => (
        <div key={label}>
          <div className="flex justify-between text-xs text-slate-500"><span>{label}</span><span>{fmt(value)}</span></div>
          <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-blue-500" style={{ width: max ? `${(value / max) * 100}%` : 0 }} /></div>
        </div>
      ))}
    </div>
  );
}

export default function Portfolio() {
  const { account, connect } = useWalletContext();
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!account) return;
    let stopped = false;
    setData(null);
    setLoading(true);
    load(account).then(d => { if (!stopped) setData(d); }).finally(() => { if (!stopped) setLoading(false); });
    return () => { stopped = true; };
  }, [account, round]);

  const page = 'max-w-2xl mx-auto px-4 py-6 pb-28 space-y-4';
  if (!account) return <div className={page}><button onClick={connect} className={`${card} w-full text-blue-600 font-bold`}>Connect wallet</button></div>;

  const available = data ? sum(data.wallets.map(w => w.balance)) : 0;
  const locked = data ? sum(data.locked.map(r => r[1])) : 0;

  return (
    <div className={page}>
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-black text-slate-800">Portfolio</h1>
        <button onClick={() => setRound(round + 1)} disabled={loading} className="text-sm font-semibold text-blue-600 disabled:opacity-50">{loading ? 'Loading...' : 'Refresh'}</button>
      </div>
      {data && (
        <>
          <div className="p-5 rounded-2xl text-white" style={{ background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)' }}>
            <p className="text-xs opacity-80">Total (wallets + locked)</p>
            <p className="text-3xl font-black">{fmt(available + locked)}</p>
            <p className="text-xs opacity-80">{fmt(available)} available · {fmt(locked)} locked</p>
          </div>
          <Group title="Wallets" rows={data.wallets.map(w => [`${w.name} · ${truncateAddress(w.address)}`, w.balance])} />
          <Group title="Locked" rows={data.locked} />
          <Group title="Sent" rows={data.sent} />
          <Group title="Received" rows={data.received} />
          <p className="text-xs text-slate-400">Sent and received count only activity LitAgent records, not plain transfers. Locked and activity figures are for the active wallet. If the network is busy, some may show 0, so refresh.</p>
        </>
      )}
    </div>
  );
}