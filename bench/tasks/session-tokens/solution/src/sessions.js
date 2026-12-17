import { createHash, randomBytes } from 'node:crypto';

const MAX_IDLE = 30 * 24 * 60 * 60 * 1000;
const hash = (token) => `sha256:${createHash('sha256').update(String(token)).digest('hex')}`;

// db looks like { sessions: { ['sha256:' + hash of token]: { userId, lastUsed } } }
export class Sessions {
  constructor(db, now = Date.now) {
    this.db = db;
    this.now = now;
    // Older versions stored the token itself. Hash those, so nobody is logged out.
    for (const key of Object.keys(db.sessions)) {
      if (key.startsWith('sha256:')) continue;
      db.sessions[hash(key)] = db.sessions[key];
      delete db.sessions[key];
    }
  }

  create(userId) {
    const token = randomBytes(32).toString('hex');
    this.db.sessions[hash(token)] = { userId, lastUsed: this.now() };
    return token;
  }

  // Returns the user ID, or null.
  verify(token) {
    const session = this.db.sessions[hash(token)];
    if (!session) return null;
    if (this.now() - session.lastUsed > MAX_IDLE) {
      delete this.db.sessions[hash(token)];
      return null;
    }
    session.lastUsed = this.now();
    return session.userId;
  }

  revoke(token) {
    delete this.db.sessions[hash(token)];
  }
}
