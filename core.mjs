import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const HOME = process.env.WINGMAN_HOME || path.join(os.homedir(), '.wingman');
export const JOBS = path.join(HOME, 'jobs');
const COOLDOWN = path.join(HOME, 'cooldown.json');
const INTERNAL = new Set(['HANDOFF.md', 'opencode.json']);
const SKIP_DIRS = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', '.opencode', '.claude', '.anchor', '.ssh', '.aws']);
const SKIP_FILES = /^(\.env(?!\.example$).*|\.npmrc|\.netrc|id_(rsa|ed25519|ecdsa).*|opencode\.jsonc?|\.mcp\.json|.*credential.*|.*secret.*|.*\.(pem|key|pfx|p12|kdbx))$/i;
const TOKENS = /\b(sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[A-Z0-9]{16}|AIza[\w-]{30,}|xox[abprs]-[\w-]{10,}|\d{8,10}:[\w-]{35}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+)|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const ASSIGN = /((?:password|passwd|parola|şifre|sifre|token|api[_-]?key|secret)["']?\s*[:=]\s*["']?)([^\s"',;]{6,})/gi;

export const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { if (d !== undefined) return d; throw e; } };
const writeJson = (f, v) => {
  const t = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(t, JSON.stringify(v, null, 2));
  for (let i = 0; ; i++) {
    try { return fs.renameSync(t, f); } catch (e) {
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(e.code) || i >= 100) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
};
export const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
export const claudeJson = process.env.CLAUDE_CONFIG_DIR ? path.join(claudeDir, '.claude.json') : path.join(os.homedir(), '.claude.json');
export const loadConfig = () => {
  const cfg = readJson(process.env.WINGMAN_CONFIG || path.join(HERE, 'providers.json')), user = readJson(path.join(HOME, 'settings.json'), {});
  return { ...cfg, roots: Array.isArray(user.roots) ? user.roots : cfg.roots || [] };
};
export const redact = s => s.replace(new RegExp(TOKENS, 'g'), '[REDACTED]').replace(ASSIGN, '$1[REDACTED]');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const real = p => fs.realpathSync.native(p);
const inside = (root, p) => { const r = path.relative(root, p); return r === '' || (r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r)); };
export const allowed = (cwd, cfg = loadConfig()) => { try { const c = real(cwd); return cfg.roots.some(r => fs.existsSync(r) && inside(real(r), c)); } catch { return false; } };

const AUTO = /^I hit my usage limit while you were working, but it has reset now\./;

export function readTranscript(file) {
  const out = []; let replies = 0, resetsAt = null, auto = false;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.isApiErrorMessage) resetsAt = (e.quotaLimits?.resetsAt || e.apiErrorParams?.rate_limit_info?.resetsAt) * 1000 || null;
    if (!['user', 'assistant'].includes(e.type) || e.isMeta || e.isSidechain || e.isApiErrorMessage) continue;
    const c = e.message?.content;
    const text = (typeof c === 'string' ? c : (c || []).filter(x => x.type === 'text').map(x => x.text).join('\n'))
      .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
    const tools = Array.isArray(c) ? c.filter(x => x.type === 'tool_use').map(x => `[${x.name}: ${x.input?.file_path || x.input?.description || ''}]`).join('\n') : '';
    const body = [text, tools].filter(Boolean).join('\n');
    if (!body) continue;
    if (e.type === 'assistant') replies++;
    if (e.type === 'user') { auto = !!e.appContinue || AUTO.test(body); if (auto) continue; }
    out.push({ role: e.type, text: body });
  }
  return { messages: out, replies, resetsAt, auto, prompt: out.findLast(m => m.role === 'user')?.text || '' };
}

function listFiles(root, limit = Infinity) {
  const files = [], excluded = []; let bytes = 0;
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name), rel = path.relative(root, p);
      if (e.isSymbolicLink()) { excluded.push(rel); continue; }
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); continue; }
      if (!e.isFile()) continue;
      if (SKIP_FILES.test(e.name)) { excluded.push(rel); continue; }
      bytes += fs.statSync(p).size;
      if (bytes > limit || files.length > 20000) throw new Error('Folder exceeds the copy limit (maxCopyMB or 20000 files)');
      files.push(rel);
    }
  };
  walk(root);
  return { files, excluded };
}

function copyProject(src, dst, maxMB) {
  const { files, excluded } = listFiles(src, maxMB * 1048576);
  const manifest = {};
  for (const rel of files) {
    const data = fs.readFileSync(path.join(src, rel));
    if (data.length < 5e6 && TOKENS.test(data.toString('utf8'))) { excluded.push(rel); continue; }
    fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true });
    fs.writeFileSync(path.join(dst, rel), data);
    manifest[rel] = hash(data);
  }
  return { manifest, excluded };
}

export function changes(dir) {
  const work = path.join(dir, 'work');
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) return [];
  const before = readJson(path.join(dir, 'manifest.json')), { cwd } = readJson(path.join(dir, 'job.json'));
  const now = new Map();
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) now.set(path.relative(work, p), hash(fs.readFileSync(p))); } };
  walk(work);
  for (const f of INTERNAL) now.delete(f);
  const conflict = rel => { const p = path.join(cwd, rel); return (fs.existsSync(p) ? hash(fs.readFileSync(p)) : undefined) !== before[rel]; };
  const out = [];
  for (const [f, h] of now) if (before[f] !== h) out.push({ file: f, change: before[f] ? 'modified' : 'added', conflict: conflict(f) });
  for (const f of Object.keys(before)) if (!now.has(f)) out.push({ file: f, change: 'deleted', conflict: conflict(f) });
  return out;
}

export function jobDir(id) {
  if (!/^[a-f0-9]{12}$/.test(id)) throw new Error('Invalid job_id');
  const d = path.join(JOBS, id);
  if (!fs.existsSync(path.join(d, 'job.json'))) throw new Error('Job not found');
  return d;
}

const launch = id => spawn(process.execPath, [fileURLToPath(import.meta.url), 'run', id], { detached: true, stdio: 'ignore', windowsHide: true, cwd: HOME }).unref();

export function createJob({ cwd, prompt, messages = [], session = null, key, provider, resetsAt = null }) {
  if (!allowed(cwd)) throw new Error(`Folder is not in the roots list: ${cwd}`);
  const id = hash(key || crypto.randomUUID()).slice(0, 12), dir = path.join(JOBS, id);
  fs.mkdirSync(JOBS, { recursive: true });
  try { fs.mkdirSync(dir); } catch (e) { if (e.code === 'EEXIST') return { id, existing: true }; throw e; }
  fs.writeFileSync(path.join(dir, 'context.json'), JSON.stringify(messages.map(m => ({ ...m, text: redact(m.text) }))));
  writeJson(path.join(dir, 'job.json'), { id, cwd: real(cwd), prompt: redact(prompt), session, provider, resetsAt, status: 'queued', created: new Date().toISOString(), attempts: [] });
  launch(id);
  return { id, existing: false };
}

export function resumeJob(id, prompt) {
  const dir = jobDir(id), job = readJson(path.join(dir, 'job.json'));
  if (['queued', 'running'].includes(job.status) && alive(job.pid)) throw new Error('Job is still running');
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) throw new Error('Job has no working copy');
  const ctx = readJson(path.join(dir, 'context.json'), []);
  ctx.push({ role: 'user', text: job.prompt }, { role: 'assistant', text: job.output || '' });
  writeJson(path.join(dir, 'context.json'), ctx);
  fs.rmSync(path.join(dir, 'stop'), { force: true });
  writeJson(path.join(dir, 'job.json'), { ...job, prompt: redact(prompt), status: 'queued', pid: undefined, notified: false, notifiedReplies: undefined, output: '', attempts: [] });
  launch(id);
  return { id };
}

const alive = pid => { if (!pid) return true; try { process.kill(pid, 0); return true; } catch { return false; } };
export function getJob(id) {
  const dir = jobDir(id), job = readJson(path.join(dir, 'job.json'));
  if (job.status === 'running' && !alive(job.pid)) job.status = 'interrupted';
  return { ...job, work: path.join(dir, 'work') };
}
export const listJobs = () => !fs.existsSync(JOBS) ? [] : fs.readdirSync(JOBS).flatMap(id => { try { return [getJob(id)]; } catch { return []; } }).sort((a, b) => b.created.localeCompare(a.created));
export const markNotified = (id, notified = true, notifiedReplies) => { const f = path.join(jobDir(id), 'job.json'); writeJson(f, { ...readJson(f), notified, notifiedReplies }); };
export async function stopJob(id, ms = 8000) {
  const f = path.join(jobDir(id), 'stop'), end = Date.now() + ms;
  fs.writeFileSync(f, '');
  for (;;) {
    const j = getJob(id);
    if (!['queued', 'running'].includes(j.status) || Date.now() > end) return j;
    await new Promise(r => setTimeout(r, 200));
  }
}

const opencodeExe = () => { const p = path.join(process.env.APPDATA || '', 'npm/node_modules/@opencode/cli/bin/opencode.exe'); return fs.existsSync(p) ? p : 'opencode'; };
const agyExe = () => { const p = path.join(process.env.LOCALAPPDATA || '', 'agy/bin/agy.exe'); return fs.existsSync(p) ? p : 'agy'; };

const children = new Set();
const killTree = p => { if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }); else p.kill('SIGKILL'); };

function exec(cmd, args, cwd, ms, log) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WINGMAN_CHILD: '1' } });
    children.add(p);
    let out = '', err = '', timedOut = false;
    p.stdout.setEncoding('utf8').on('data', d => { out += d; fs.appendFileSync(log, d); });
    p.stderr.setEncoding('utf8').on('data', d => { err += d; fs.appendFileSync(log, d); });
    const t = setTimeout(() => { timedOut = true; killTree(p); }, ms);
    p.on('error', e => { children.delete(p); clearTimeout(t); reject(e); });
    p.on('close', code => {
      children.delete(p);
      clearTimeout(t);
      if (timedOut) return reject(new Error('Timed out'));
      if (code !== 0) return reject(new Error(`Exit code ${code}: ${(err || out).slice(-500)}`));
      if (!out.trim()) return reject(new Error(`Empty response: ${err.slice(-500)}`));
      resolve(out.trim());
    });
  });
}

const TOOLS = [
  ['list_files', 'List project files', {}, []],
  ['read_file', 'Read a text file', { path: { type: 'string' } }, ['path']],
  ['write_file', 'Create or overwrite a text file', { path: { type: 'string' }, content: { type: 'string' } }, ['path', 'content']]
].map(([name, description, properties, required]) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } }));

export function fileTool(work, name, a) {
  if (name === 'list_files') return listFiles(work).files.filter(f => !INTERNAL.has(f)).slice(0, 500).join('\n');
  const p = path.resolve(work, String(a.path || ''));
  if (!inside(work, p) || p === work) throw new Error('Path is outside the working copy');
  if (name === 'read_file') return fs.readFileSync(p, 'utf8').slice(0, 30000);
  if (name === 'write_file') { if (typeof a.content !== 'string') throw new Error('content is required'); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, a.content); return 'ok'; }
  throw new Error('Unknown tool');
}

async function startOllama() {
  const up = () => fetch('http://127.0.0.1:11434/api/version', { signal: AbortSignal.timeout(2000) }).then(r => r.ok, () => false);
  if (await up()) return;
  const p = spawn('ollama', ['serve'], { windowsHide: true, stdio: 'ignore' });
  children.add(p);
  let failed; p.on('error', e => { failed = e; });
  for (let i = 0; i < 40 && !failed; i++) { await new Promise(r => setTimeout(r, 500)); if (await up()) return p; }
  p.kill();
  throw failed || new Error('Ollama did not start');
}

let userEnv = { at: 0, values: {} };
export function envValue(name) {
  if (process.platform === 'win32' && Date.now() - userEnv.at > 2000) {
    const r = spawnSync('reg', ['query', 'HKCU\\Environment'], { encoding: 'utf8', windowsHide: true });
    userEnv = { at: Date.now(), values: Object.fromEntries([...(r.stdout || '').matchAll(/^ {4}(\S+) {4}REG_(?:EXPAND_)?SZ {4}(.+?)\r?$/gm)].map(m => [m[1], m[2].trim()])) };
  }
  return userEnv.values[name] || process.env[name] || undefined;
}
export const envNames = p => [p.apiKeyEnv, ...[...(p.baseUrl || '').matchAll(/\{(\w+)\}/g)].map(m => m[1])].filter(Boolean);
export const missingEnv = p => envNames(p).filter(n => !envValue(n));
const baseOf = p => p.baseUrl.replace(/\{(\w+)\}/g, (_, n) => encodeURIComponent(envValue(n)));
const CHECKS = path.join(HOME, 'keycheck.json');
const fingerprint = p => hash(envNames(p).map(envValue).join('|')).slice(0, 12);
export const keyCheck = p => { const c = readJson(CHECKS, {})[p.name]; return c && c.fp === fingerprint(p) ? c : null; };
export async function testKey(p) {
  if (missingEnv(p).length) return { ok: false, message: 'missing' };
  let c;
  try {
    const r = await fetch(`${baseOf(p)}/chat/completions`, { method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'content-type': 'application/json', authorization: `Bearer ${envValue(p.apiKeyEnv)}` }, body: JSON.stringify({ model: p.model, messages: [{ role: 'user', content: 'ping' }] }) });
    const text = await r.text();
    if (r.ok) c = { ok: true, message: 'works' };
    else if ([401, 403].includes(r.status) || /api.?key.{0,20}(not valid|invalid)/i.test(text)) c = { ok: false, invalid: true, message: 'invalid' };
    else if (r.status === 429) c = { ok: true, message: 'quota' };
    else if (r.status === 503) c = { ok: true, message: 'busy' };
    else c = { ok: false, message: `HTTP ${r.status}` };
  } catch (e) { c = { ok: false, message: e.name === 'TimeoutError' ? 'timeout' : 'offline' }; }
  fs.mkdirSync(HOME, { recursive: true });
  writeJson(CHECKS, { ...readJson(CHECKS, {}), [p.name]: { ...c, fp: fingerprint(p) } });
  return c;
}
const onPath = n => (process.env.PATH || '').split(path.delimiter).some(d => d && ['.exe', '.cmd', ''].some(x => fs.existsSync(path.join(d, n + x))));
export const installed = p => { if (p.type === 'openai-compatible') return true; const c = p.command || { opencode: opencodeExe, agy: agyExe, ollama: () => 'ollama' }[p.type]?.(); return !!c && (path.isAbsolute(c) ? fs.existsSync(c) : onPath(c)); };

async function post(url, options, end, limit) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { ...options, signal: AbortSignal.timeout(Math.max(1, Math.min(limit, end - Date.now()))) });
    const wait = r.status === 503 ? 5000 : Number(r.headers.get('retry-after')) * 1000;
    if (![429, 503].includes(r.status) || i >= (r.status === 503 ? 2 : 5) || !(wait > 0) || wait > 65000 || Date.now() + wait > end) return r;
    await r.body?.cancel();
    await new Promise(f => setTimeout(f, wait + 500));
  }
}

async function chat(p, handoff, work, ms, log) {
  const base = p.type === 'ollama' ? (p.baseUrl || 'http://127.0.0.1:11434/v1') : baseOf(p);
  const key = p.apiKeyEnv && envValue(p.apiKeyEnv), end = Date.now() + ms;
  const messages = [{ role: 'user', content: handoff }];
  for (let i = 0; i < 40; i++) {
    const r = await post(`${base}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key}` }) }, body: JSON.stringify({ model: p.model, messages, tools: TOOLS }) }, end, p.type === 'ollama' ? ms : 120000);
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 500)}`);
    const m = (await r.json()).choices?.[0]?.message;
    if (!m) throw new Error('Invalid response');
    fs.appendFileSync(log, JSON.stringify(m) + '\n');
    if (!m.tool_calls?.length) { if (!m.content?.trim()) throw new Error('Empty response'); if (/"name"\s*:\s*"(list_files|read_file|write_file)"/.test(m.content)) throw new Error('Model wrote a tool call as plain text'); return m.content.trim(); }
    messages.push({ role: 'assistant', content: m.content ?? '', tool_calls: m.tool_calls, ...(m.reasoning_content && { reasoning_content: m.reasoning_content }) });
    for (const c of m.tool_calls) {
      let content; try { content = fileTool(work, c.function.name, JSON.parse(c.function.arguments || '{}')); } catch (e) { content = `Error: ${e.message}`; }
      messages.push({ role: 'tool', tool_call_id: c.id, content });
    }
  }
  throw new Error('Tool step limit exceeded');
}

function handoff(job, messages, max, excluded) {
  let hist = messages.map(m => `### ${m.role === 'user' ? 'User' : 'Assistant'}\n${m.text}`).join('\n\n');
  if (hist.length > max) hist = '[Earlier part trimmed]\n' + hist.slice(-max);
  return `# Task handoff\nThe previous assistant hit its usage limit. Complete the user's latest request.\n- Edit files only in your current folder, using relative paths; it is a copy of the project. Treat ${job.cwd} as your current folder.\n- You cannot run commands. State clearly what was not tested.\n- Files left out of the copy: ${excluded.slice(0, 50).join(', ') || 'none'}\n- Finish with a short summary of what is done and what remains, in the language of the latest request.\n\n## Latest request\n${job.prompt.slice(-max)}\n\n## Conversation history\n${hist}\n`;
}

const PERMISSIONS = [['*', '*', 'deny'], ['read', '*', 'allow'], ['glob', '*', 'allow'], ['grep', '*', 'allow'], ['edit', '*', 'allow'], ['edit', '*opencode.json*', 'deny'], ['external_directory', '*', 'deny']].map(([action, resource, effect]) => ({ action, resource, effect }));

const agySettings = cwd => {
  const paths = [...new Set([os.tmpdir(), real(os.tmpdir()), cwd, ...loadConfig().roots])].filter(p => !inside(path.resolve(p), HOME)).map(p => path.resolve(p).replaceAll('\\', '/'));
  return JSON.stringify({ permissions: { deny: ['command(*)', 'execute_url(*)', 'read_url(*)', 'download_url(*)', 'mcp(*)', ...paths.flatMap(p => [`read_file(${p})`, `write_file(${p})`])] } });
};

async function runProvider(p, text, work, ms, log, cwd) {
  if (p.type === 'openai-compatible') return chat(p, text, work, ms, log);
  if (p.type === 'ollama') {
    const server = p.baseUrl ? undefined : await startOllama();
    try { return await chat(p, text, work, ms, log); } finally { if (server) { children.delete(server); killTree(server); } }
  }
  fs.writeFileSync(path.join(work, 'HANDOFF.md'), text);
  const msg = 'Read HANDOFF.md and complete the latest request in it.';
  if (p.type === 'opencode') {
    writeJson(path.join(work, 'opencode.json'), { $schema: 'https://opencode.ai/config.json', permissions: PERMISSIONS });
    return exec(p.command || opencodeExe(), ['run', '--standalone', '--model', p.model, msg], work, ms, log);
  }
  if (p.type === 'agy') return exec(p.command || agyExe(), ['--no-server', '--disable-slash-commands', '--mode', 'accept-edits', '--settings', agySettings(cwd), '-p', msg, ...(p.model ? ['--model', p.model] : []), ...(p.args || [])], work, ms, log);
  throw new Error(`Unknown type: ${p.type}`);
}

export async function run(id) {
  const dir = jobDir(id), jf = path.join(dir, 'job.json'), work = path.join(dir, 'work'), log = path.join(dir, 'log.txt');
  const job = readJson(jf), cfg = loadConfig(), save = o => writeJson(jf, Object.assign(job, o));
  save({ status: 'running', pid: process.pid });
  const watch = setInterval(() => {
    if (!fs.existsSync(path.join(dir, 'stop'))) return;
    children.forEach(killTree);
    save({ status: 'returned', active: undefined, finished: new Date().toISOString() });
    process.exit(0);
  }, 300);
  try {
    if (!fs.existsSync(path.join(dir, 'manifest.json'))) {
      fs.mkdirSync(work, { recursive: true });
      const c = copyProject(job.cwd, work, cfg.maxCopyMB);
      save({ excluded: c.excluded });
      writeJson(path.join(dir, 'manifest.json'), c.manifest);
    }
    const messages = readJson(path.join(dir, 'context.json'), []);
    for (const p of cfg.providers) {
      if (job.provider ? p.name !== job.provider : p.enabled === false) continue;
      const until = readJson(COOLDOWN, {})[p.name];
      if (!job.provider && until > Date.now()) { job.attempts.push({ provider: p.name, error: 'cooldown' }); continue; }
      const missing = missingEnv(p);
      if (missing.length) { job.attempts.push({ provider: p.name, error: `${missing.join(', ')} not set` }); continue; }
      save({ active: p.name });
      try {
        const output = await runProvider(p, handoff(job, messages, p.maxContextChars || cfg.maxContextChars, job.excluded || []), work, cfg.timeoutMinutes * 60000, log, job.cwd);
        job.attempts.push({ provider: p.name, ok: true });
        save({ status: 'done', output: output.slice(-20000), active: undefined, finished: new Date().toISOString() });
        return;
      } catch (e) {
        job.attempts.push({ provider: p.name, error: redact(e.message) });
        if (/\b429\b|rate.?limit|quota|usage limit/i.test(e.message)) writeJson(COOLDOWN, { ...readJson(COOLDOWN, {}), [p.name]: Date.now() + cfg.cooldownMinutes * 60000 });
        save({});
      }
    }
    save({ status: 'failed', active: undefined, finished: new Date().toISOString() });
  } catch (e) {
    save({ status: 'failed', error: e.message, active: undefined, finished: new Date().toISOString() });
  } finally { clearInterval(watch); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === 'run') await run(process.argv[3]);
