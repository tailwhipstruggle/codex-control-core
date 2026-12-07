// Session: waitForTurn resolution, filtering, the inactivity
// watchdog, the overall timeout, and close semantics — all against
// a scripted fake WsClient (no sockets).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppServerSession } from '../src/session.mjs';

const THREAD = '0192test-0000-4000-8000-0000000000cc';
const OTHER = '0192test-0000-4000-8000-0000000000dd';
const TURN = '0192turn-0000-4000-8000-0000000000ee';

function fakeWs() {
  return {
    onNotification: null,
    onServerRequest: null,
    onClose: null,
    calls: [],
    async call(method, params) {
      this.calls.push([method, params]);
      if (method === 'turn/start') return { turn: { id: TURN, status: 'inProgress' } };
      return {};
    },
    emit(msg) { if (this.onNotification) this.onNotification(msg); },
    close() { if (this.onClose) this.onClose(); },
  };
}
const completed = (threadId, turnId, status = 'completed') => ({
  method: 'turn/completed',
  params: { threadId, turn: { id: turnId, status } },
});
const delta = (threadId) => ({
  method: 'item/agentMessage/delta',
  params: { threadId, delta: 'x' },
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('waitForTurn resolves on the matching completion', async () => {
  const s = new AppServerSession(fakeWs());
  const p = s.waitForTurn(THREAD, { timeoutMs: 2000, inactivityMs: 1000 });
  s.ws.emit(completed(THREAD, TURN));
  const r = await p;
  assert.equal(r.threadId, THREAD);
  assert.equal(r.turnId, TURN);
  assert.equal(r.status, 'completed');
});

test('waitForTurn ignores completions for other threads', async () => {
  const s = new AppServerSession(fakeWs());
  const p = s.waitForTurn(THREAD, { timeoutMs: 2000, inactivityMs: 1000 });
  s.ws.emit(completed(OTHER, TURN));
  s.ws.emit(completed(THREAD, TURN, 'interrupted'));
  const r = await p;
  assert.equal(r.status, 'interrupted');
});

test('waitForTurn with a turnId ignores other turns on the same thread', async () => {
  const s = new AppServerSession(fakeWs());
  const p = s.waitForTurn(THREAD, { turnId: TURN, timeoutMs: 2000, inactivityMs: 1000 });
  s.ws.emit(completed(THREAD, 'some-other-turn'));
  s.ws.emit(completed(THREAD, TURN));
  const r = await p;
  assert.equal(r.turnId, TURN);
});

test('inactivity watchdog rejects when the thread goes silent', async () => {
  const s = new AppServerSession(fakeWs());
  await assert.rejects(
    () => s.waitForTurn(THREAD, { timeoutMs: 5000, inactivityMs: 60 }),
    (e) => e.message === 'session_watchdog_inactivity' && e.threadId === THREAD,
  );
});

test('activity resets the watchdog; completion then resolves', async () => {
  const s = new AppServerSession(fakeWs());
  const p = s.waitForTurn(THREAD, { timeoutMs: 5000, inactivityMs: 70 });
  for (let i = 0; i < 4; i++) { await sleep(40); s.ws.emit(delta(THREAD)); }
  s.ws.emit(completed(THREAD, TURN));
  const r = await p;
  assert.equal(r.status, 'completed');
});

test('activity on OTHER threads does not reset the watchdog', async () => {
  const s = new AppServerSession(fakeWs());
  const p = s.waitForTurn(THREAD, { timeoutMs: 5000, inactivityMs: 60 });
  const ticker = setInterval(() => s.ws.emit(delta(OTHER)), 25);
  await assert.rejects(p, /session_watchdog_inactivity/);
  clearInterval(ticker);
});

test('overall timeout rejects with session_wait_timeout', async () => {
  const s = new AppServerSession(fakeWs());
  const p = s.waitForTurn(THREAD, { timeoutMs: 60, inactivityMs: 5000 });
  const ticker = setInterval(() => s.ws.emit(delta(THREAD)), 20);
  await assert.rejects(p, /session_wait_timeout/);
  clearInterval(ticker);
});

test('socket close rejects pending waits; later waits fail fast', async () => {
  const s = new AppServerSession(fakeWs());
  const p = s.waitForTurn(THREAD, { timeoutMs: 5000, inactivityMs: 5000 });
  s.close();
  await assert.rejects(p, /session_closed/);
  await assert.rejects(() => s.waitForTurn(THREAD), /session_closed/);
});

test('startTurn passes through and returns the turn', async () => {
  const s = new AppServerSession(fakeWs());
  const turn = await s.startTurn(THREAD, [{ type: 'text', text: 'hi' }]);
  assert.equal(turn.id, TURN);
  assert.deepEqual(s.ws.calls[0][0], 'turn/start');
});
