import { getContacts } from '../services/contacts';

export default function ContactPicker({ onPick }: { onPick: (address: string) => void }) {
  const contacts = getContacts().sort((a, b) => a.name.localeCompare(b.name));
  if (!contacts.length) return null;
  return (
    <select value="" onChange={e => onPick(e.target.value)} className="w-full mb-2 px-3 py-2 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600 outline-none">
      <option value="" disabled>📇 Choose from contacts</option>
      {contacts.map(c => <option key={c.name} value={c.address}>{c.name} · {c.address.slice(0, 6)}...{c.address.slice(-4)}</option>)}
    </select>
  );
}