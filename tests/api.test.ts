import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { Gift, Memory, Planner, Recipient, SantaGroup, SantaReveal, SharedGroup, SuggestionResult, User } from '../shared/types.ts';
import { createApp } from '../server/app.ts';
import { Db } from '../server/db.ts';
import { looksLike } from '../server/routes/shared.ts';

let server: Server;
let base = '';
before(async () => {
  server = createApp(new Db(':memory:')).listen(0);
  await new Promise((ok) => server.once('listening', ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => { server.closeAllConnections(); server.close(); });

class Person {
  cookie = '';
  user!: User;
  async raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(base + path, { method, headers: { cookie: this.cookie, ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0]!;
    return { status: res.status, body: await res.json() as any };
  }
  async ok<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await this.raw(method, path, body);
    assert.ok(r.status < 300, `${method} ${path} gave ${r.status}: ${JSON.stringify(r.body)}`);
    return r.body as T;
  }
  async fails(status: number, method: string, path: string, body?: unknown) {
    const r = await this.raw(method, path, body);
    assert.equal(r.status, status, `${method} ${path}: ${JSON.stringify(r.body)}`);
    return r.body as { error: string; code?: string; fields?: Record<string, string> };
  }
  static async join(name: string) {
    const p = new Person();
    p.user = (await p.ok('POST', '/auth/register', { name, email: `${name}${Math.random()}@example.test`, password: 'long enough' })).user;
    return p;
  }
  planner = () => this.ok<Planner>('GET', '/planner');
}

test('accounts: register, sign in, sign out, password change', async () => {
  const a = new Person();
  const creds = { name: 'Ann', email: 'Ann@Example.test', password: 'long enough' };
  const { user } = await a.ok('POST', '/auth/register', creds);
  assert.equal(user.passwordHash, undefined);
  assert.equal(user.settings.currency, 'ZAR');
  await new Person().fails(409, 'POST', '/auth/register', creds);
  assert.ok((await new Person().fails(400, 'POST', '/auth/register', { ...creds, email: 'x', password: 'short' })).fields!.email);
  const b = new Person();
  await b.fails(401, 'POST', '/auth/login', { ...creds, password: 'wrong' });
  await b.ok('POST', '/auth/login', creds);
  await a.ok('POST', '/me/password', { current: 'long enough', next: 'even longer' });
  await b.fails(401, 'GET', '/planner');
  await a.ok('POST', '/auth/logout');
  await a.fails(401, 'GET', '/planner');
  assert.equal((await b.raw('POST', '/auth/login', { ...creds, password: 'even longer' }, { origin: 'https://evil.test' })).status, 403);
});

test('recipients, memories and gifts belong to one user', async () => {
  const [a, b] = [await Person.join('A'), await Person.join('B')];
  const r = await a.ok<Recipient>('POST', '/recipients', { name: ' Lerato ', relationship: 'Sister', interests: ['Reading'], budget: 500, birthday: '--02-29' });
  assert.equal(r.name, 'Lerato');
  assert.ok((await a.fails(400, 'POST', '/recipients', { name: '', birthday: '2025-02-29' })).fields!.birthday);
  const edited = await a.ok<Recipient>('PATCH', `/recipients/${r.id}`, { notes: 'Likes ribbon' });
  assert.deepEqual([edited.interests, edited.budget, edited.notes], [['Reading'], 500, 'Likes ribbon']);
  const m = await a.ok<Memory>('POST', '/memories', { recipientId: r.id, text: 'Wants a Kindle', date: '2026-05-01' });
  const g = await a.ok<Gift>('POST', '/gifts', { recipientId: r.id, name: 'Kindle', status: 'idea', memoryId: m.id, estimate: 2500 });
  assert.equal((await a.planner()).memories[0]!.giftId, g.id);
  for (const [method, path, body] of [['PATCH', `/recipients/${r.id}`, { name: 'x' }], ['DELETE', `/recipients/${r.id}`], ['PATCH', `/gifts/${g.id}`, { name: 'x' }], ['DELETE', `/gifts/${g.id}`], ['DELETE', `/memories/${m.id}`], ['POST', '/gifts', { name: 'x', recipientId: r.id }], ['POST', '/memories', { recipientId: r.id, text: 'x', date: '2026-05-01' }], ['POST', '/suggestions', { recipientId: r.id }]] as const) {
    await b.fails(404, method, path, body);
  }
  assert.ok((await a.fails(400, 'POST', '/gifts', { name: 'x', link: 'javascript:alert(1)' })).fields!.link);
  await a.ok('DELETE', `/recipients/${r.id}`);
  const p = await a.planner();
  assert.equal(p.memories.length, 0);
  assert.deepEqual([p.gifts[0]!.recipientId, p.gifts[0]!.forLabel], [null, 'Lerato']);
});

test('gift progress: statuses, checklist, price and returns', async () => {
  const a = await Person.join('A');
  const g = await a.ok<Gift>('POST', '/gifts', { name: 'Scarf', estimate: 300 });
  assert.equal(g.status, 'planned');
  await a.fails(400, 'PATCH', `/gifts/${g.id}`, { returnStatus: 'requested' });
  const bought = await a.ok<Gift>('POST', `/gifts/${g.id}/status`, { status: 'purchased', actual: 279.99 });
  assert.deepEqual([bought.status, bought.actual, bought.prep.purchased], ['purchased', 279.99, true]);
  assert.ok(bought.purchasedAt);
  const wrapped = await a.ok<Gift>('POST', `/gifts/${g.id}/step`, { step: 'wrapped', done: true });
  assert.deepEqual([wrapped.status, wrapped.actual], ['wrapped', 279.99]);
  assert.equal((await a.ok<Gift>('PATCH', `/gifts/${g.id}`, { returnStatus: 'refunded', returnBy: '2027-01-10' })).returnStatus, 'refunded');
  const undone = await a.ok<Gift>('POST', `/gifts/${g.id}/step`, { step: 'purchased', done: false });
  assert.deepEqual([undone.status, undone.actual, undone.returnStatus, undone.purchasedAt], ['planned', null, 'none', null]);
  assert.ok((await a.planner()).activity.some((x) => x.text === 'Purchased Scarf'));
});

test('ideas: library fallback is labelled, and rejections stick', async () => {
  const a = await Person.join('A');
  const r = await a.ok<Recipient>('POST', '/recipients', { name: 'Sis', relationship: 'Sister', interests: ['Reading', 'Skincare', 'Travelling'] });
  const one = await a.ok<SuggestionResult>('POST', '/suggestions', { recipientId: r.id, budget: 500, source: 'claude' });
  assert.equal(one.source, 'library');
  const no = one.suggestions[0]!.name;
  await a.ok('POST', '/rejected', { recipientId: r.id, name: no });
  const two = await a.ok<SuggestionResult>('POST', '/suggestions', { recipientId: r.id, budget: 500 });
  assert.ok(!two.suggestions.some((s) => s.name === no));
  await a.ok('DELETE', '/rejected', { recipientId: r.id, name: no });
  assert.equal((await a.planner()).rejected.length, 0);
});

test('pictures: only real images, only the owner can attach them', async () => {
  const [a, b] = [await Person.join('A'), await Person.join('B')];
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await a.fails(400, 'POST', '/images', { data: `data:image/png;base64,${Buffer.from('<svg onload=1>').toString('base64')}` });
  const { id } = await a.ok('POST', '/images', { data: png });
  await b.fails(404, 'POST', '/recipients', { name: 'x', photo: id });
  assert.equal((await a.ok<Recipient>('POST', '/recipients', { name: 'x', photo: id })).photo, id);
  const res = await fetch(`${base}/images/${id}`, { headers: { cookie: a.cookie } });
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(`${base}/images/${id}`)).status, 401);
});

test('secret santa: private, valid, and the organiser cannot peek', async () => {
  const host = await Person.join('Host');
  const guest = await Person.join('Guest');
  let g = await host.ok<SantaGroup>('POST', '/santa/groups', { name: 'Office', spendLimit: 250, participants: ['Ben', 'Cara', 'Dan'] });
  const id = (n: string) => g.participants.find((p) => p.name === n)!.id;
  await host.fails(409, 'POST', `/santa/groups/${g.id}/participants`, { name: 'ben' });
  g = await host.ok('POST', `/santa/groups/${g.id}/exclusions`, { a: id('Ben'), b: id('Cara') });
  await host.fails(409, 'POST', `/santa/groups/${g.id}/exclusions`, { a: id('Cara'), b: id('Ben') });
  await guest.fails(404, 'GET', `/santa/groups/${g.id}`);

  // Ben has no account; Cara is signed in as Guest.
  const anon = new Person();
  const ben = (await anon.ok('POST', `/santa/invite/${g.inviteCode}/claim/${id('Ben')}`)).token as string;
  await anon.fails(409, 'POST', `/santa/invite/${g.inviteCode}/claim/${id('Ben')}`);
  const cara = (await guest.ok('POST', `/santa/invite/${g.inviteCode}/claim/${id('Cara')}`)).token as string;
  assert.equal((await guest.ok<SantaGroup>('GET', `/santa/groups/${g.id}`)).exclusions.length, 0);
  await guest.fails(403, 'POST', `/santa/groups/${g.id}/draw`);
  await anon.fails(409, 'POST', `/santa/mine/${ben}/reveal`);
  await anon.ok('PATCH', `/santa/mine/${ben}`, { wishlist: 'Socks' });
  await host.fails(403, 'PATCH', `/santa/groups/${g.id}/participants/${id('Ben')}`, { wishlist: 'Nope' });

  g = await host.ok('POST', `/santa/groups/${g.id}/draw`);
  assert.equal((await anon.ok<SantaReveal>('GET', `/santa/mine/${ben}`)).match, null, 'hidden until revealed');
  const benDrew = await anon.ok<SantaReveal>('POST', `/santa/mine/${ben}/reveal`);
  const caraDrew = await guest.ok<SantaReveal>('POST', `/santa/mine/${cara}/reveal`);
  assert.ok(!['Ben', 'Cara'].includes(benDrew.match!.name) && !['Ben', 'Cara'].includes(caraDrew.match!.name));
  assert.notEqual(benDrew.match!.name, caraDrew.match!.name);

  // Nothing the organiser or another member can read holds a token or a match.
  const seen = JSON.stringify([await host.ok('GET', '/santa/groups'), await host.planner(), await anon.ok('GET', `/santa/invite/${g.inviteCode}`)]);
  assert.ok(!seen.includes(ben) && !seen.includes(cara) && !/receiver|giver|match/i.test(seen));

  // Changing who takes part cancels the draw; resetting a spot kills the old link.
  g = await host.ok('POST', `/santa/groups/${g.id}/participants`, { name: 'Eve' });
  assert.equal(g.drawnAt, null);
  assert.equal((await anon.ok<SantaReveal>('GET', `/santa/mine/${ben}`)).match, null);
  await host.ok('POST', `/santa/groups/${g.id}/participants/${id('Ben')}/reset`);
  await anon.fails(404, 'GET', `/santa/mine/${ben}`);
});

test('shared planning: joining, hiding surprises, reserving and syncing', async () => {
  const [ann, bo, mum] = [await Person.join('Ann'), await Person.join('Bo'), await Person.join('Mum')];
  const rec = await ann.ok<Recipient>('POST', '/recipients', { name: 'Mum', relationship: 'Mother', interests: ['Tea'], dislikes: ['Lilies'], notes: 'PRIVATE-NOTE' });
  await ann.ok('POST', '/memories', { recipientId: rec.id, text: 'PRIVATE-MEMORY', date: '2026-01-01' });
  let g = await ann.ok<SharedGroup>('POST', '/groups', { name: 'For Mum' });
  await bo.fails(404, 'GET', `/groups/${g.id}`);
  for (const p of [bo, mum]) await p.ok('POST', `/invites/${g.inviteCode}`);

  g = await ann.ok('POST', `/groups/${g.id}/people`, { recipientId: rec.id, fields: ['interests'], wishlist: 'A teapot', hiddenFrom: [mum.user.id] });
  const pid = g.people[0]!.id;
  const boSees = await bo.ok<SharedGroup>('GET', `/groups/${g.id}`);
  assert.deepEqual(boSees.people[0]!.details, { interests: ['Tea'] });
  assert.ok(!/PRIVATE|Lilies/.test(JSON.stringify(boSees)));

  g = await ann.ok('POST', `/groups/${g.id}/items`, { personId: pid, name: 'Glass teapot', estimate: 400 });
  const iid = g.items[0]!.id;
  await ann.ok('POST', `/groups/${g.id}/comments`, { text: 'SURPRISE', itemId: iid });
  const mumSees = await mum.ok<SharedGroup>('GET', `/groups/${g.id}`);
  assert.deepEqual([mumSees.people, mumSees.items, mumSees.comments], [[], [], []]);
  await mum.fails(404, 'POST', `/groups/${g.id}/items/${iid}/claim`);
  await ann.fails(400, 'POST', `/groups/${g.id}/items/${iid}/assign`, { userId: mum.user.id });
  assert.equal((await mum.ok('GET', '/groups'))[0].total, 0);

  const dup = await bo.fails(409, 'POST', `/groups/${g.id}/items`, { personId: pid, name: 'A teapot in glass' });
  assert.equal(dup.code, 'similar');
  await ann.ok('POST', `/groups/${g.id}/items/${iid}/assign`, { userId: bo.user.id });

  // Two people reach for it at the same moment: exactly one gets it.
  const race = await Promise.all([ann, bo].map((p) => p.raw('POST', `/groups/${g.id}/items/${iid}/claim`)));
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  const winner = race[0]!.status === 200 ? ann : bo;
  const other = winner === ann ? bo : ann;
  const mine = (await winner.planner()).gifts.find((x) => x.sharedItemId === iid)!;
  assert.equal(mine.forLabel, 'Mum');
  assert.equal((await other.planner()).gifts.length, 0);
  await other.fails(403, 'POST', `/groups/${g.id}/items/${iid}/release`);

  await winner.ok('POST', `/gifts/${mine.id}/status`, { status: 'purchased', actual: 399 });
  const after = await other.ok<SharedGroup>('GET', `/groups/${g.id}`);
  assert.equal(after.items[0]!.status, 'purchased');
  assert.ok(!JSON.stringify(after).includes('399'), 'the price paid stays private');
  await winner.fails(409, 'POST', `/groups/${g.id}/items/${iid}/release`);

  await winner.ok('DELETE', `/gifts/${mine.id}`);
  assert.equal((await other.ok<SharedGroup>('GET', `/groups/${g.id}`)).items[0]!.status, 'open');
  await bo.ok('POST', `/groups/${g.id}/items/${iid}/claim`);
  await ann.ok('DELETE', `/groups/${g.id}/members/${bo.user.id}`);
  await bo.fails(404, 'GET', `/groups/${g.id}`);
  assert.equal((await ann.ok<SharedGroup>('GET', `/groups/${g.id}`)).items[0]!.status, 'open');
  assert.equal((await bo.planner()).gifts[0]!.sharedItemId, null);
});

test('shared planning: live updates reach members', async () => {
  const [ann, bo] = [await Person.join('Ann'), await Person.join('Bo')];
  const g = await ann.ok<SharedGroup>('POST', '/groups', { name: 'Live' });
  await bo.ok('POST', `/invites/${g.inviteCode}`);
  const stop = new AbortController();
  const res = await fetch(`${base}/groups/${g.id}/live`, { headers: { cookie: bo.cookie }, signal: stop.signal });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  await reader.read();
  await ann.ok('POST', `/groups/${g.id}/comments`, { text: 'Hello' });
  assert.match((await reader.read()).value!, /changed/);
  stop.abort();
});

test('duplicate check tells same from similar-sounding', () => {
  assert.ok(looksLike('Kindle e-reader', 'E-reader (Kindle)'));
  assert.ok(looksLike('Glass teapot', 'teapot'));
  assert.ok(!looksLike('Blue scarf', 'Blue mug'));
});

test('demo, export, clearing and deleting', async () => {
  const d = new Person();
  const { user } = await d.ok('POST', '/auth/demo');
  assert.ok(user.isDemo);
  const p = await d.planner();
  assert.ok(p.recipients.length >= 5 && p.gifts.length >= 5 && p.memories.length >= 5);
  assert.equal((await d.ok('GET', '/me/export')).account.passwordHash, undefined);
  await d.fails(409, 'POST', '/me/sample');
  await d.ok('DELETE', '/me/planner');
  assert.equal((await d.planner()).recipients.length, 0);
  await d.ok('POST', '/me/sample');
  await d.ok('DELETE', '/me');
  await d.fails(401, 'GET', '/planner');
});
