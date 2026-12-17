export function addContact(contacts, { name, email }) {
  const key = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) throw new Error(`Invalid email: ${email}`);
  if (contacts.has(key)) return false;
  contacts.set(key, { name: name.trim(), email: key });
  return true;
}
