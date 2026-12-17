import { randomBytes } from 'node:crypto';

// db looks like { sessions: { [token]: { userId, lastUsed } } }
export class Sessions {
  constructor(db, now = Date.now) {
    this.db = db;
    this.now = now;
  }

  create(userId) {
    const token = randomBytes(32).toString('hex');
    this.db.sessions[token] = { userId, lastUsed: this.now() };
    return token;
  }

  // Returns the user ID, or null.
  verify(token) {
    const session = this.db.sessions[token];
    if (!session) return null;
    session.lastUsed = this.now();
    return session.userId;
  }

  revoke(token) {
    delete this.db.sessions[token];
  }
}
