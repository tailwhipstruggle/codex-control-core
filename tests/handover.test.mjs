// Handover: lock-path math, lock polling against a temp codex home,
// and the check-in/check-out sequences against scripted fake clients.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  writerLockPath, writerLockExists, waitForWriterLock,
  checkinViaPipe, checkinViaServer, checkoutViaServer,
} from '../src/handover.mjs';

const THREAD = '0192test-0000-4000-8000-0000000000bb';
const home = mkdtempSync(join(tmpdir(), 'core-handover-'));
mkdirSync(join(home, 'thread-writer-locks'), { recursive: true });
const lock = writerLockPath(THREAD, home);

test('writer lock path + existence', () => {
  assert.ok(lock.endsWith(join('thread-writer-locks', `${THREAD}.lock`)));
  assert.equal(writerLockExists(THREAD, home), false);
  writeFileSync(lock, '');
  assert.equal(writerLockExists(THREAD, home), true);
  rmSync(lock);
});

test('waitForWriterLock observes appearance and disappearance', async () => {
  setTimeout(() => writeFileSync(lock, ''), 60);
  assert.equal(await waitForWriterLock(THREAD, { present: true, timeoutMs: 2000, pollMs: 20, home }), true);
  setTimeout(() => rmSync(lock), 60);
  assert.equal(await waitForWriterLock(THREAD, { present: false, timeoutMs: 2000, pollMs: 20, home }), true);
  assert.equal(await waitForWriterLock(THREAD, { present: true, timeoutMs: 120, pollMs: 20, home }), false);
});

// Fake PipeClient: records calls; its archive(true) drops the lock,
// mimicking Desktop's backend unloading the thread.
function fakePipe({ releaseOnArchive = true, failUnarchive = false } = {}) {
  const calls = [];
  return {
    calls,
    async callTool(tool, args) {
      calls.push([tool, args.archived]);
      if (tool !== 'set_thread_archived') throw new Error('unexpected tool ' + tool);
      if (args.archived === true && releaseOnArchive) writeFileSync(lock, ''); // placeholder, removed below
      if (args.archived === true && releaseOnArchive) rmSync(lock, { force: true });
      if (args.archived === false && failUnarchive) throw new Error('boom');
      return { threadId: THREAD, archived: args.archived };
    },
  };
}

test('checkinViaPipe: archive -> lock gone -> unarchive', async () => {
  writeFileSync(lock, '');
  const pipe = fakePipe();
  const r = await checkinViaPipe(pipe, THREAD, { home, pollMs: 10, timeoutMs: 2000 });
  assert.deepEqual(r, { released: true, via: 'pipe' });
  assert.deepEqual(pipe.calls, [['set_thread_archived', true], ['set_thread_archived', false]]);
});

test('checkinViaPipe: unconfirmed release rolls back and throws', async () => {
  writeFileSync(lock, '');
  const pipe = fakePipe({ releaseOnArchive: false });
  await assert.rejects(() => checkinViaPipe(pipe, THREAD, { home, pollMs: 10, timeoutMs: 120 }), /handover_release_unconfirmed/);
  assert.deepEqual(pipe.calls, [['set_thread_archived', true], ['set_thread_archived', false]]);
  rmSync(lock, { force: true });
});

test('checkinViaPipe: released but unarchive failed is its own error', async () => {
  writeFileSync(lock, '');
  const pipe = fakePipe({ failUnarchive: true });
  await assert.rejects(() => checkinViaPipe(pipe, THREAD, { home, pollMs: 10, timeoutMs: 2000 }), /handover_released_but_archived/);
});

// Fake WsClient with a loaded set.
function fakeWs() {
  const loaded = new Set([THREAD]);
  const calls = [];
  return {
    calls, loaded,
    async call(method, params) {
      calls.push(method);
      if (method === 'thread/archive') { loaded.delete(params.threadId); return {}; }
      if (method === 'thread/loaded/list') return { data: [...loaded] };
      if (method === 'thread/unarchive') return { thread: { id: params.threadId } };
      if (method === 'thread/resume') {
        if (loaded.has(params.threadId)) throw new Error('already has an active writer');
        loaded.add(params.threadId);
        return { thread: { id: params.threadId } };
      }
      throw new Error('unexpected method ' + method);
    },
  };
}

test('checkinViaServer + checkoutViaServer round trip', async () => {
  const ws = fakeWs();
  const r = await checkinViaServer(ws, THREAD);
  assert.deepEqual(r, { released: true, via: 'app-server' });
  assert.equal(ws.loaded.has(THREAD), false);
  const out = await checkoutViaServer(ws, THREAD);
  assert.equal(out.resumed, true);
  assert.equal(ws.loaded.has(THREAD), true);
});

// Regression (2026-12-07 review): when the archive does not unload
// the thread, check-in must roll the archive back before throwing,
// or the thread stays archived and invisible although its holder
// never released it.
function fakeWsStuck() {
  const calls = [];
  return {
    calls,
    async call(method) {
      calls.push(method);
      if (method === 'thread/loaded/list') return { data: [THREAD] }; // still loaded
      return {};
    },
  };
}

test('checkinViaServer: unconfirmed release rolls back the archive', async () => {
  const ws = fakeWsStuck();
  await assert.rejects(() => checkinViaServer(ws, THREAD), /handover_release_unconfirmed/);
  assert.deepEqual(ws.calls, ['thread/archive', 'thread/loaded/list', 'thread/unarchive']);
});
