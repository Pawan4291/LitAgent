export interface Contact { name: string; address: string; note?: string; }
const KEY = 'litagent_contacts';

export function getContacts(): Contact[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}

export const saveContacts = (list: Contact[]) => localStorage.setItem(KEY, JSON.stringify(list));
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const nameFor = (address: string) => getContacts().find(c => same(c.address, address))?.name;

// Returns a reply if the message is a contact command, otherwise null
export function contactCommand(message: string): string | null {
  const text = message.trim().replace(/[.!?]+$/, '');
  let m = text.match(/^(?:save|add) contact (\S+) (0x[a-fA-F0-9]{40})$/i);
  if (m) {
    const [, name, address] = m;
    saveContacts([...getContacts().filter(c => !same(c.name, name)), { name, address }]);
    return `📇 Saved **${name}**: \`${address}\``;
  }
  m = text.match(/^(?:delete|remove) contact (\S+)$/i);
  if (m) {
    const name = m[1];
    const left = getContacts().filter(c => !same(c.name, name));
    if (left.length === getContacts().length) return `❌ No contact called **${name}**.`;
    saveContacts(left);
    return `🗑️ Deleted **${name}**.`;
  }
  if (/^(?:(?:show|list|view|open|see)(?: me)?(?: all)?(?: my)? |my )contacts?(?: list| book)?$/i.test(text)) {
    const list = getContacts();
    if (!list.length) return '📇 No contacts yet. Type: *save contact Rahul 0x...*';
    return list.map(c => `📇 **${c.name}**: \`${c.address}\``).join('\n');
  }
  if (/^(save|add) contact\b/i.test(text)) return '❌ Type it like this: *save contact Rahul 0x...* (full address, one-word name)';
  return null;
}

// "send 0.1 to Rahul" -> "send 0.1 to 0x..."
export function applyContacts(message: string): string {
  return getContacts().reduce((text, c) => {
    const name = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text.replace(new RegExp(`\\b(to|pay) ${name}(?![\\w])`, 'gi'), (_, word) => `${word} ${c.address}`);
  }, message);
}