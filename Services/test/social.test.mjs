import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Social, Parties } from '../social/social.mjs';
import { Chat, filter, fold } from '../social/chat.mjs';
import { Moderation } from '../social/moderation.mjs';
const code = (c) => (e) => e.code === c;
const T0 = Date.parse('2026-12-20T10:00:00Z');
const world = (names = ['ann', 'bob', 'cy', 'dee', 'eve']) => { const clock = { t: T0 }, s = new Social({ now: () => clock.t }); names.forEach((n) => s.add(n, n)); return { s, clock }; };
const befriend = (s, a, b) => { s.request(a, b); s.accept(b, a); };

test('friends: request, accept, decline, cancel, remove, limits, search', () => {
  const { s } = world(); assert.deepEqual(s.request('ann', 'bob'), { status: 'requested' }); assert.deepEqual(s.incoming('bob'), ['ann']); assert.deepEqual(s.request('bob', 'ann'), { status: 'friends' }); assert.ok(s.friends.get('ann').has('bob'));
  s.request('ann', 'cy'); s.decline('cy', 'ann'); assert.deepEqual(s.incoming('cy'), []); s.request('ann', 'cy'); s.cancel('ann', 'cy'); assert.deepEqual(s.incoming('cy'), []); s.remove('ann', 'bob'); assert.equal(s.friends.get('bob').has('ann'), false);
  assert.throws(() => s.request('ann', 'ann'), code('no_player')); assert.throws(() => s.request('ann', 'nobody'), code('no_player')); assert.throws(() => s.accept('ann', 'eve'), code('no_request'));
  assert.deepEqual(s.search('ann', 'bob').map((x) => x.name), ['bob']); assert.throws(() => s.search('ann', 'bo'), code('too_short'));
  const t = world(Array.from({ length: 30 }, (_, i) => `p${String(i).padStart(2, '0')}`)); t.s.maxPending = 5; for (let i = 1; i <= 5; i++) t.s.request('p00', `p0${i}`); assert.throws(() => t.s.request('p00', 'p06'), code('too_many_pending'));
  const u = world(Array.from({ length: 40 }, (_, i) => `q${String(i).padStart(2, '0')}`)); u.s.maxPending = 99; for (let i = 1; i <= 20; i++) u.s.request('q00', `q${String(i).padStart(2, '0')}`); assert.throws(() => u.s.request('q00', 'q21'), code('slow_down')); u.clock.t += 3600e3 + 1; u.s.request('q00', 'q21');
});
test('blocks: silent, symmetric, never told; search and presence hide', () => {
  const { s } = world(); befriend(s, 'ann', 'bob'); s.block('bob', 'ann'); assert.equal(s.friends.get('ann').has('bob'), false);
  assert.deepEqual(s.request('ann', 'bob'), { status: 'requested' }); assert.deepEqual(s.incoming('bob'), []);   // looks sent, is never delivered
  assert.deepEqual(s.search('ann', 'bob'), []); assert.deepEqual(s.search('ann', 'nonexistent'), []); assert.throws(() => s.request('bob', 'ann'), code('you_blocked_them')); s.unblock('bob', 'ann'); assert.deepEqual(s.search('ann', 'bob').map((x) => x.name), ['bob']);
  s.block('bob', 'ann'); assert.equal(s.canChat('ann', 'bob'), false); assert.equal(s.canChat('bob', 'ann'), false);
});
test('presence privacy matrix and push', () => {
  const { s } = world(); befriend(s, 'ann', 'bob'); const seen = []; s.watch('ann', (who, p) => seen.push([who, p.state]));
  s.setPresence('bob', { state: 'queue', mode: 'squad' }); assert.deepEqual(seen, [['bob', 'queue']]); assert.equal(s.seen('ann', 'bob').mode, 'squad'); assert.equal(s.seen('cy', 'bob').state, 'offline');   // strangers see nothing
  s.privacy.get('bob').hideOnline = true; assert.equal(s.seen('ann', 'bob').state, 'offline'); assert.equal(s.seen('bob', 'bob').state, 'queue'); s.privacy.get('bob').hideOnline = false; s.block('ann', 'bob'); assert.equal(s.seen('ann', 'bob').state, 'offline'); assert.equal(s.seen('bob', 'ann').state, 'offline');
  const parties = new Parties({ social: s }); s.unblock('ann', 'bob'); befriend(s, 'ann', 'bob'); const id = parties.create('ann'); parties.invite(id, 'ann', 'bob'); parties.join('bob', id); s.privacy.get('bob').hideOnline = true; assert.equal(s.seen('ann', 'bob', parties).state, 'queue');   // party mates still see you
});
test('party state machine: caps, leader only, readiness, invites, versions, edge cases', () => {
  const { s } = world(); ['ann', 'bob', 'cy', 'dee', 'eve'].forEach((a, i, all) => all.slice(i + 1).forEach((b) => befriend(s, a, b))); const P = new Parties({ social: s }); const id = P.create('ann', { mode: 'duo' });
  assert.throws(() => P.create('ann'), code('already_in_party')); P.join('bob', id); assert.throws(() => P.join('cy', id), code('party_full')); assert.throws(() => P.invite(id, 'bob', 'cy'), code('leader_only'));
  assert.throws(() => P.startSearch('bob'), code('leader_only')); assert.throws(() => P.startSearch('ann'), code('waiting_for_party')); P.setReady('bob', true); assert.equal(P.startSearch('ann'), 'searching'); assert.throws(() => P.setReady('bob', false), code('party_busy')); assert.throws(() => P.setMode('ann', 'squad'), code('party_busy'));
  P.leave('ann'); assert.equal(P.get(id).state, 'idle'); assert.equal(P.get(id).leader, 'bob'); assert.deepEqual(P.events.map((e) => e.type), ['search_cancelled_member_left', 'new_leader']); P.leave('bob'); assert.throws(() => P.get(id), code('no_party'));
  const sq = P.create('cy', { mode: 'squad', access: 'invite' }); assert.throws(() => P.join('dee', sq), code('not_invited')); P.invite(sq, 'cy', 'dee'); assert.throws(() => P.join('dee', sq, { version: '0.9.0' }), code('version_mismatch')); P.join('dee', sq); P.setReady('dee', true); P.setReady('cy', true);
  P.setMode('cy', 'solo'); assert.throws(() => P.startSearch('cy'), code('party_too_large_for_mode')); P.setMode('cy', 'squad'); P.promote('cy', 'dee'); assert.equal(P.get(sq).leader, 'dee'); assert.throws(() => P.kick('cy', 'dee'), code('leader_only')); P.kick('dee', 'cy'); assert.equal(P.of('cy'), null);
  s.block('eve', 'dee'); P.invite(sq, 'dee', 'eve'); assert.throws(() => P.join('eve', sq), code('not_invited')); P.disconnect('dee'); assert.equal(P.of('dee'), null); P.matched; assert.deepEqual(P.leave('nobody'), null);
});
test('chat: filters survive evasion tricks, links blocked, flood and duplicates limited, shadow mute, privacy, reports keep the buffer', () => {
  const { s, clock } = world(); befriend(s, 'ann', 'bob'); const c = new Chat({ social: s, now: () => clock.t }), m = ['ann', 'bob', 'cy'];
  for (const bad of ['f u c k', 'f.u.c.k', 'FUUUCK', 'sh1t', 'b!tch', 'fu\u200bck', 'ｆｕｃｋ', 'f_u-c_k']) assert.equal(filter(bad).clean, false, bad); for (const ok of ['good game', 'class assignment', 'Scunthorpe', 'pass the shot', 'hello world']) assert.equal(filter(ok).clean, true, ok);
  for (const link of ['http://x.example', 'visit www.thing', 'join discord.gg/abc', 'go to scam dot com', 'join 10.0.0.1']) assert.equal(filter(link).clean, false, link); assert.equal(fold('Ƒuck'), 'fuck');
  assert.deepEqual(c.send({ from: 'ann', channel: 'party', members: m, text: 'drop at the docks' }).delivered, ['bob', 'cy']); assert.throws(() => c.send({ from: 'ann', channel: 'party', members: m, text: 'drop at the docks' }), code('duplicate'));
  assert.throws(() => c.send({ from: 'ann', channel: 'party', members: m, text: 'f u c k' }), code('message_blocked')); assert.throws(() => c.send({ from: 'ann', channel: 'party', members: m, text: 'x'.repeat(201) }), code('too_long')); assert.throws(() => c.send({ from: 'ann', channel: 'party', members: m, text: '  \u200b ' }), code('empty')); assert.throws(() => c.send({ from: 'ann', channel: 'shout', members: m, text: 'hi' }), code('bad_channel'));
  for (let i = 0; i < 3; i++) c.send({ from: 'bob', channel: 'team', members: m, text: `msg ${i}` }); c.send({ from: 'bob', channel: 'team', members: m, text: 'msg 3' }); c.send({ from: 'bob', channel: 'team', members: m, text: 'msg 4' }); assert.throws(() => c.send({ from: 'bob', channel: 'team', members: m, text: 'msg 5' }), code('slow_down')); clock.t += 6000; c.send({ from: 'bob', channel: 'team', members: m, text: 'msg 5' });
  c.shadowMute('cy'); const r = c.send({ from: 'cy', channel: 'team', members: m, text: 'you cannot see me' }); assert.deepEqual(r.delivered, []); assert.equal(r.echo.text, 'you cannot see me'); c.unmute('cy');
  s.privacy.get('cy').chat = 'friends'; assert.deepEqual(c.send({ from: 'ann', channel: 'match', members: m, text: 'hello all' }).delivered, ['bob']); s.privacy.get('cy').chat = 'off'; assert.equal(c.send({ from: 'bob', channel: 'match', members: m, text: 'again' }).delivered.includes('cy'), false);
  const w = c.send({ from: 'ann', channel: 'whisper', members: [], to: 'bob', text: 'psst' }); assert.deepEqual(w.delivered, ['bob']); assert.throws(() => c.send({ from: 'ann', channel: 'whisper', members: [], text: 'x' }), code('no_recipient'));
  const rep = c.report(r.key, 'ann', 'cy'); assert.ok(rep.messages.length >= 1); assert.equal(c.saved.length, 1); assert.ok(!('shadow' in rep.messages[0]));
});
test('moderation: report dedupe and limits, RBAC, sanctions enforced through isSanctioned, appeals, evasion, retention', () => {
  const clock = { t: T0 }, notes = [], m = new Moderation({ now: () => clock.t, notify: (a, n) => notes.push([a, n.kind]) }); m.addStaff('viewer1', 'viewer'); m.addStaff('mod1', 'moderator'); m.addStaff('mod2', 'moderator'); m.addStaff('admin1', 'admin');
  assert.equal(m.report({ reporter: 'r1', target: 'cheater', reason: 'cheating' }).duplicate, false); assert.equal(m.report({ reporter: 'r1', target: 'cheater', reason: 'cheating' }).duplicate, true); m.report({ reporter: 'r2', target: 'cheater', reason: 'cheating' }); m.report({ reporter: 'r3', target: 'cheater', reason: 'cheating' }); assert.equal(m.queue.length, 1); assert.equal(m.queue[0].priority, 'high');
  assert.throws(() => m.report({ reporter: 'r1', target: 'r1', reason: 'abuse' }), code('self')); assert.throws(() => m.report({ reporter: 'r1', target: 'x', reason: 'because' }), code('bad_reason')); for (let i = 0; i < 10; i++) m.report({ reporter: 'spammer', target: `t${i}`, reason: 'spam' }); assert.throws(() => m.report({ reporter: 'spammer', target: 'tx', reason: 'spam' }), code('report_limit'));
  m.report({ reporter: 'r9', target: 'rude', reason: 'abuse' }); assert.equal(m.next('viewer1').target, 'cheater'); assert.throws(() => m.sanction('viewer1', 'cheater', 'warn'), code('forbidden')); assert.throws(() => m.sanction('mod1', 'cheater', 'ban'), code('forbidden')); assert.throws(() => m.sanction('mod1', 'cheater', 'mute', { days: 0 }), code('bad_duration'));
  const mute = m.sanction('mod1', 'rude', 'mute', { days: 2 }); assert.ok(m.isSanctioned('rude', 'mute')); clock.t += 3 * 86400e3; assert.equal(m.isSanctioned('rude', 'mute'), null); clock.t = T0;
  const ban = m.sanction('admin1', 'cheater', 'ban'); assert.ok(m.isSanctioned('cheater', 'ban')); assert.deepEqual(notes.at(-1), ['cheater', 'ban']); m.sanction('admin1', 'sneaky', 'shadow_ban'); assert.ok(m.isSanctioned('sneaky', 'shadow_ban')); assert.ok(!notes.some((n) => n[0] === 'sneaky'));
  assert.ok(m.audit.some((a) => a.action === 'denied')); const ap = m.appeal('cheater', ban.id, 'wrongly banned'); assert.throws(() => m.appeal('cheater', ban.id, 'again'), code('already_appealed')); assert.throws(() => m.appeal('someone', ban.id, 'x'), code('no_sanction'));
  assert.throws(() => m.review('viewer1', ap.id, 'overturned'), code('forbidden')); m.addStaff('admin2', 'admin'); assert.throws(() => m.review('admin1', ap.id, 'overturned'), code('cannot_review_own_sanction')); assert.throws(() => m.review('admin2', ap.id, 'maybe'), code('bad_decision')); m.review('admin2', ap.id, 'overturned'); assert.equal(m.isSanctioned('cheater', 'ban'), null); assert.throws(() => m.review('admin2', ap.id, 'upheld'), code('already_decided'));
  const w = m.sanction('mod1', 'x', 'warn'); assert.throws(() => m.appeal('x', w.id, 'no'), code('not_appealable'));
  const b = m.sanction('admin1', 'banned1', 'ban'); assert.equal(m.seenDevice('banned1', 'dev-abc'), false); assert.equal(m.seenDevice('fresh', 'dev-abc'), true); assert.equal(m.queue.at(-1).reason, 'ban_evasion'); assert.ok(b); assert.equal(m.isSanctioned('fresh', 'ban'), null);   // flagged for a human, not banned by the machine
  clock.t += 31 * 86400e3; assert.ok(m.purge() > 0);
});
