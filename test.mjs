import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'devir-')), proj = path.join(T, 'proj');
process.env.WINGMAN_HOME = path.join(T, 'home');
process.env.WINGMAN_CONFIG = path.join(T, 'cfg.json');
fs.mkdirSync(proj);
fs.writeFileSync(path.join(proj, 'a.txt'), 'eski');
fs.writeFileSync(path.join(proj, '.env'), 'X=1');
fs.writeFileSync(path.join(proj, 'ayar.json'), '{"t":"ghp_' + 'a'.repeat(36) + '"}');
const c = await import('./core.mjs');

let waited = false;
process.env.DEVIR_TEST_KEY = 'anahtar';
process.env.DEVIR_TEST_YOL = 'bekle';
const server = http.createServer(async (q, r) => {
  let b = ''; for await (const d of q) b += d;
  if (q.url.startsWith('/yavas')) { const m = JSON.parse(b).messages; if (m.length > 1) return; }
  if (q.url.startsWith('/limit')) { r.writeHead(429); return r.end('rate limit'); }
  if (q.url.startsWith('/bekle') && !waited) { waited = true; r.writeHead(429, { 'retry-after': '1' }); return r.end(); }
  if (q.url.startsWith('/bekle')) assert.equal(q.headers.authorization, 'Bearer anahtar');
  const m = JSON.parse(b).messages, call = (id, path) => ({ id, type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path, content: 'yeni' }) } });
  r.end(JSON.stringify({ choices: [{ message: m.length === 1 ? { role: 'assistant', tool_calls: [call('1', 'a.txt'), call('2', '../kacis.txt')] } : { role: 'assistant', content: 'tamam' } }] }));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}`;
fs.writeFileSync(process.env.WINGMAN_CONFIG, JSON.stringify({ roots: [proj], timeoutMinutes: 1, cooldownMinutes: 60, maxContextChars: 1000, maxCopyMB: 5, providers: [
  { name: 'dolu', type: 'openai-compatible', baseUrl: url + '/limit', model: 'x' }, { name: 'iyi', type: 'openai-compatible', baseUrl: url + '/ok', model: 'x' },
  { name: 'yavas', type: 'openai-compatible', baseUrl: url + '/yavas', model: 'x', enabled: false },
  { name: 'bekleyen', type: 'openai-compatible', baseUrl: url + '/{DEVIR_TEST_YOL}', model: 'x', apiKeyEnv: 'DEVIR_TEST_KEY' }] }));
test.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(T, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });

const wait = async id => { for (let i = 0; i < 100; i++) { const j = c.getJob(id); if (['done', 'failed'].includes(j.status)) return j; await new Promise(r => setTimeout(r, 100)); } throw new Error('süre doldu'); };

test('429 sonrası sıradaki sağlayıcı, izole kopya, tekrar koruması', async () => {
  const { id } = c.createJob({ cwd: proj, prompt: 'yap', key: 'k' });
  assert.equal(c.createJob({ cwd: proj, prompt: 'yap', key: 'k' }).existing, true);
  const j = await wait(id);
  assert.equal(j.status, 'done');
  assert.deepEqual(j.attempts.map(a => [a.provider, !!a.ok]), [['dolu', false], ['iyi', true]]);
  assert.equal(fs.readFileSync(path.join(proj, 'a.txt'), 'utf8'), 'eski');
  assert.equal(fs.existsSync(path.join(j.work, '../kacis.txt')), false);
  assert.deepEqual(c.changes(c.jobDir(id)), [{ file: 'a.txt', change: 'modified', conflict: false }]);
  assert.deepEqual(j.excluded.sort(), ['.env', 'ayar.json']);
  c.resumeJob(id, 'devam');
  await new Promise(r => setTimeout(r, 50));
  const k = await wait(id);
  assert.equal(k.status, 'done');
  assert.equal(k.attempts[0].error, 'cooldown');
});
test('retry-after beklenir, anahtar ve adres değişkeni kullanılır', async () => {
  const j = await wait(c.createJob({ cwd: proj, prompt: 'yap', provider: 'bekleyen' }).id);
  assert.equal(j.status, 'done');
  assert.equal(waited, true);
  assert.deepEqual(c.missingEnv({ apiKeyEnv: 'DEVIR_OLMAYAN', baseUrl: '{DEVIR_TEST_YOL}' }), ['DEVIR_OLMAYAN']);
});
test('roots dışı klasör reddedilir', () => assert.throws(() => c.createJob({ cwd: T, prompt: 'x' })));
test('sırlar gizlenir', () => assert.equal(c.redact('password=abc12345 sk-' + 'a'.repeat(20)), 'password=[REDACTED] [REDACTED]'));
test('transcript ayıklama', () => {
  const f = path.join(T, 't.jsonl');
  fs.writeFileSync(f, [{ type: 'user', message: { content: '<system-reminder>gizli</system-reminder>merhaba' } }, { type: 'assistant', isApiErrorMessage: true, message: { content: [{ type: 'text', text: 'limit' }] } }, { type: 'user', message: { content: [{ type: 'tool_result', content: 'x' }] } }].map(JSON.stringify).join('\n'));
  assert.deepEqual(c.readTranscript(f), { messages: [{ role: 'user', text: 'merhaba' }], replies: 0, resetsAt: null, auto: false, prompt: 'merhaba' });
});

const { spawnSync } = await import('node:child_process');
const env = { ...process.env }; delete env.WINGMAN_CHILD;
const tf = path.join(T, 's.jsonl'), line = o => fs.appendFileSync(tf, JSON.stringify(o) + '\n');
const hook = (event, session) => spawnSync(process.execPath, ['hook.mjs'], { env, encoding: 'utf8', input: JSON.stringify({ hook_event_name: event, error: 'rate_limit', cwd: proj, session_id: session, transcript_path: tf }) }).stdout;
const until = async f => { for (let i = 0; i < 100; i++) { if (f()) return; await new Promise(r => setTimeout(r, 100)); } throw new Error('süre doldu'); };
const slow = async (session, resetsAt) => { const { id } = c.createJob({ cwd: proj, prompt: 'yap', provider: 'yavas', session, resetsAt }); await until(() => c.getJob(id).status === 'running' && c.changes(c.jobDir(id)).length); return id; };

test('limit açılınca çalışan model durur, yarım iş Claude\'a döner', async () => {
  const id = await slow('s1', Date.now() - 1000), out = hook('UserPromptSubmit', 's1'), j = c.getJob(id);
  assert.equal(j.status, 'returned');
  assert.match(out, new RegExp(id));
  assert.match(out, /a\.txt/);
  assert.equal(fs.readFileSync(path.join(proj, 'a.txt'), 'utf8'), 'eski');
  assert.throws(() => process.kill(j.pid, 0));
  assert.equal(hook('UserPromptSubmit', 's1'), '');
});
test('limit sürerken model durdurulmaz', async () => {
  const id = await slow('s2', Date.now() + 3600000);
  assert.equal(hook('UserPromptSubmit', 's2'), '');
  assert.equal(c.getJob(id).status, 'running');
  await c.stopJob(id);
});
test('devam mesajı yine limite takılırsa bildirim kaybolmaz', async () => {
  line({ type: 'user', message: { content: 'düzelt' } });
  line({ type: 'assistant', isApiErrorMessage: true, quotaLimits: { resetsAt: 1000 }, message: { content: [{ type: 'text', text: 'limit' }] } });
  hook('StopFailure', 's3');
  const own = () => c.listJobs().filter(j => j.session === 's3');
  assert.equal(own()[0].resetsAt, 1000000);
  await wait(own()[0].id);
  assert.notEqual(hook('UserPromptSubmit', 's3'), '');
  line({ type: 'user', appContinue: true, message: { content: 'I hit my usage limit while you were working, but it has reset now. Please continue from where you left off.' } });
  hook('StopFailure', 's3');
  assert.equal(own().length, 1);
  assert.notEqual(hook('UserPromptSubmit', 's3'), '');
});
