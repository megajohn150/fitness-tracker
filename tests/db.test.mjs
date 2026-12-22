// The offline queue and the sync in js/db.js, against a fake Supabase: nothing reaches the network.
// These guard the data: a change must never be lost, reordered or overwritten by a stale read.
// Run with: node --test
import nodeTest from 'node:test';
// A broken queue can loop forever (resending one change): a time limit turns that hang into a failure.
const test = (name, fn) => nodeTest(name, { timeout: 5000 }, fn);
import assert from 'node:assert/strict';

// ---- a browser just big enough for db.js ----
const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
};
let isOnline = true;
Object.defineProperty(globalThis, 'navigator', { value: { get onLine() { return isOnline; } }, configurable: true });
const handlers = {};
globalThis.addEventListener = (type, fn) => { handlers[type] = fn; };

// ---- fake Supabase: every awaited query lands in `calls`, `reply` decides its answer ----
const calls = [];
let reply = () => ({ data: null, error: null, status: 200 });
const query = (table) => {
  const q = { table, steps: [] };
  const chain = new Proxy({}, {
    get(_, name) {
      if (name === 'then') return (ok, bad) => Promise.resolve().then(() => { calls.push(q); return reply(q); }).then(ok, bad);
      return (...args) => { q.steps.push([name, ...args]); return chain; };
    },
  });
  return chain;
};
globalThis.self = {
  supabase: {
    createClient: () => ({
      from: query,
      auth: {
        getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }),
        signOut: async () => ({}),
      },
    }),
  },
};
const fail = (status, message = 'refused') => ({ data: null, error: { message }, status });
const sent = () => calls.map((c) => `${c.table}:${c.steps[0][0]}`);
const reset = () => { calls.length = 0; reply = () => ({ data: null, error: null, status: 200 }); };

const db = await import('../js/db.js');
const data = { settings: {}, weights: [], measurements: [], phases: [], week: [{ dow: 0 }], notes: [], bag: [] };
const store = db.makeStore(data);
const outbox = () => JSON.parse(localStorage.getItem('gym.outbox.v1') ?? '[]');

test('offline: changes apply at once, wait in a saved queue, then go out in order', async () => {
  reset();
  isOnline = false;
  await store.setWeight('2027-01-04', 80.2);
  await store.setWeight('2027-01-03', 80.6);
  await store.deleteWeight('2027-01-04');
  assert.deepEqual(data.weights, [{ day: '2027-01-03', kg: 80.6 }]);
  assert.equal(calls.length, 0);
  assert.deepEqual(outbox().map((o) => o.type), ['setWeight', 'setWeight', 'deleteWeight']); // survives a closed app
  assert.equal(db.pending(), 3);

  isOnline = true;
  await db.flush();
  assert.deepEqual(sent(), ['weights:upsert', 'weights:upsert', 'weights:delete']);
  assert.deepEqual(calls[2].steps[1], ['eq', 'day', '2027-01-04']); // the delete hits the right day, after its own upsert
  assert.equal(db.pending(), 0);
  assert.equal(db.syncInfo().error, null);
});

test('no answer or a server error keeps the change and asks nothing; it is sent on the retry', async () => {
  reset();
  for (const status of [0, 401, 429, 503]) {
    reply = () => fail(status);
    await store.setSettings({ sleep_time: '23:00' });
    assert.equal(db.pending(), 1, `status ${status} kept the change`);
    assert.equal(db.syncInfo().error, null, `status ${status} is not shown as refused`);
    reply = () => ({ data: null, error: null, status: 200 });
    await db.flush();
    assert.equal(db.pending(), 0, `status ${status} went out on the retry`);
  }
});

test('a refused change blocks the queue, says which one, and can be discarded so the rest goes out', async () => {
  reset();
  reply = (q) => (q.table === 'notes' ? fail(400, 'bad note') : { data: null, error: null, status: 200 });
  await store.addNote('x');
  await store.setWeight('2027-01-05', 79.9);
  assert.equal(db.pending(), 2);
  assert.deepEqual(db.syncInfo().blocked, 'a note');
  assert.equal(db.syncInfo().error, 'bad note');
  assert.ok(!sent().includes('weights:upsert'), 'nothing behind the refused change jumps the queue');

  await db.discardBlocked();
  assert.equal(db.pending(), 0);
  assert.equal(sent().at(-1), 'weights:upsert');
  assert.equal(db.syncInfo().error, null);
});

test('loadData never lets a server read overwrite changes that are not sent yet', async () => {
  reset();
  isOnline = false;
  await store.setWeight('2027-01-06', 81);
  isOnline = true;
  reply = () => fail(0); // the queue cannot drain
  const got = await db.loadData();
  assert.deepEqual(got.weights, data.weights); // the local snapshot (written by every change), not the server
  assert.ok(got.weights.some((w) => w.day === '2027-01-06' && w.kg === 81));
  assert.ok(!calls.some((c) => c.steps[0][0] === 'select'), 'no server read while changes wait');
  reply = () => ({ data: null, error: null, status: 200 });
  await db.flush();
});

test('loadData: an empty measurement stays empty, not a 0 cm reading; weights come back as numbers', async () => {
  reset();
  reply = (q) => {
    if (q.table === 'measurements') return { data: [{ day: '2027-01-01', biceps: '40.5', quad: null, waist: '' }, { day: '2027-01-02', biceps: null, quad: '', waist: '80' }], error: null, status: 200 };
    if (q.table === 'weights') return { data: [{ day: '2027-01-01', kg: '80.40' }], error: null, status: 200 };
    if (q.table === 'settings') return { data: { sleep_time: '23:30' }, error: null, status: 200 };
    return { data: [{ id: 1 }], error: null, status: 200 };
  };
  const got = await db.loadData();
  assert.deepEqual(got.measurements, [{ day: '2027-01-01', biceps: 40.5, quad: null, waist: null }, { day: '2027-01-02', biceps: null, quad: null, waist: 80 }]);
  assert.deepEqual(got.weights, [{ day: '2027-01-01', kg: 80.4 }]);
});

test('loadData returns null when a change was made while the read was on its way', async () => {
  reset();
  let release;
  const gate = new Promise((r) => { release = r; });
  reply = (q) => (q.table === 'settings' && q.steps[0][0] === 'select' ? gate.then(() => ({ data: {}, error: null, status: 200 })) : { data: [{ id: 1 }], error: null, status: 200 });
  const loading = db.loadData();
  await new Promise((r) => setTimeout(r, 0));
  await store.setWeight('2027-01-07', 80); // made during the read
  release();
  assert.equal(await loading, null);
});

test('signing out removes the snapshot and the queue, so the next account never sees them', async () => {
  reset();
  localStorage.setItem('gym.cache.v1', '{}');
  isOnline = false;
  await store.setWeight('2027-01-08', 80);
  await db.auth.signOut();
  assert.equal(localStorage.getItem('gym.cache.v1'), null);
  assert.equal(localStorage.getItem('gym.outbox.v1'), null);
  isOnline = true;
});
