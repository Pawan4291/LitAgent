import { useState } from 'react';
import { BookUser, Copy, Pencil, Trash2 } from 'lucide-react';
import { getContacts, saveContacts, Contact } from '../services/contacts';
import { isValidAddress } from '../services/ethers';

const EMPTY = { name: '', address: '', note: '' };
const inputClass = 'w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-blue-400';

export default function Contacts() {
  const [list, setList] = useState<Contact[]>(getContacts);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const update = (next: Contact[]) => { saveContacts(next); setList(next); };
  const reset = () => { setForm(EMPTY); setEditing(''); };

  const submit = () => {
    const name = form.name.trim();
    const address = form.address.trim();
    const others = list.filter(c => c.name !== editing);
    if (!name || /\s/.test(name)) return setStatus('Name must be one word.');
    if (!isValidAddress(address)) return setStatus('That address is not valid.');
    if (others.some(c => c.name.toLowerCase() === name.toLowerCase())) return setStatus('That name is already saved.');
    const same = others.find(c => c.address.toLowerCase() === address.toLowerCase());
    if (same) return setStatus(`That address is already saved as ${same.name}.`);
    update([...others, { name, address, note: form.note.trim() }]);
    setStatus(`Saved ${name}.`);
    reset();
  };

  const remove = (name: string) => {
    if (!window.confirm(`Delete ${name}?`)) return;
    update(list.filter(c => c.name !== name));
    if (editing === name) reset();
  };

  const copy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setStatus(`${label} copied.`);
  };

  const q = search.toLowerCase();
  const shown = list
    .filter(c => `${c.name} ${c.address} ${c.note || ''}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 pb-28 space-y-4">
      <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2"><BookUser className="w-6 h-6 text-blue-600" /> Contacts</h1>

      <div className="p-4 rounded-2xl bg-white/90 border border-slate-200 shadow-sm space-y-2">
        <input className={inputClass} placeholder="Name (one word)" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
        <input className={`${inputClass} font-mono`} placeholder="Wallet address (0x...)" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} />
        <input className={inputClass} placeholder="Note (optional)" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} />
        <div className="flex gap-2">
          <button onClick={submit} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white" style={{ background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)' }}>
            {editing ? 'Save changes' : 'Add contact'}
          </button>
          {editing && <button onClick={reset} className="px-4 rounded-xl border border-slate-200 text-sm text-slate-600">Cancel</button>}
        </div>
        {status && <p className="text-xs text-slate-500">{status}</p>}
      </div>

      {list.length > 0 && <input className={inputClass} placeholder="Search contacts" value={search} onChange={e => setSearch(e.target.value)} />}
      {!shown.length && <p className="text-center text-sm text-slate-400">No contacts {list.length ? 'found' : 'yet'}.</p>}

      {shown.map(c => (
        <div key={c.name} className="p-4 rounded-2xl bg-white/90 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-slate-800">{c.name}</p>
            <div className="flex gap-3 text-slate-400">
              <button title="Copy address" onClick={() => copy(c.address, 'Address')}><Copy className="w-4 h-4" /></button>
              <button title="Edit" onClick={() => { setForm({ name: c.name, address: c.address, note: c.note || '' }); setEditing(c.name); window.scrollTo(0, 0); }}><Pencil className="w-4 h-4" /></button>
              <button title="Delete" onClick={() => remove(c.name)} className="hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
          <p className="text-xs font-mono text-slate-500 break-all mt-1">{c.address}</p>
          {c.note && <p className="text-xs text-slate-400 mt-1">{c.note}</p>}
          <button onClick={() => copy(`Send 0.001 zkLTC to ${c.name}`, 'Command')} className="mt-2 text-xs font-semibold text-blue-600">Copy send command</button>
        </div>
      ))}
    </div>
  );
}