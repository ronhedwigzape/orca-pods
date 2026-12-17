import test from 'node:test';
import assert from 'node:assert/strict';
import { Sessions } from '../src/sessions.js';

test('creates, verifies and revokes a session', () => {
  const sessions = new Sessions({ sessions: {} });
  const token = sessions.create('ana');
  assert.equal(sessions.verify(token), 'ana');
  sessions.revoke(token);
  assert.equal(sessions.verify(token), null);
});
