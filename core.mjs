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
let texts;
export const say = (key, ...a) => {
  texts ||= readJson(path.join(HERE, 'lang.json'), {});
  const lang = [readJson(path.join(HOME, 'settings.json'), {}).lang, Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2)].find(l => texts[l]) || 'en';
  return (texts[lang]?.[key] ?? key).replace(/\{(\d)\}/g, (_, i) => a[i] ?? '');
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
    if (e.type === 'assistant' && !String(e.message.id).startsWith('msg_wingman_')) replies++;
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

function snapshotProject(src, maxMB, backup) {
  const { files, excluded } = listFiles(src, maxMB * 1048576);
  const manifest = {};
  for (const rel of files) {
    const data = fs.readFileSync(path.join(src, rel));
    if (data.length < 5e6 && TOKENS.test(data.toString('utf8'))) excluded.push(rel);
    fs.mkdirSync(path.dirname(path.join(backup, rel)), { recursive: true });
    fs.writeFileSync(path.join(backup, rel), data);
    manifest[rel] = hash(data);
  }
  return { manifest, excluded };
}

function walkHashes(root) {
  const now = new Map();
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); }
      else if (e.isFile() && !SKIP_FILES.test(e.name)) now.set(path.relative(root, p), hash(fs.readFileSync(p)));
    }
  };
  walk(root);
  return now;
}

export function changes(dir) {
  const frozen = readJson(path.join(dir, 'inPlaceChanges.json'), null);
  return [...(frozen || diff(dir, true)), ...diff(dir, false)];
}

const freezeChanges = dir => { if (fs.existsSync(path.join(dir, 'inPlaceManifest.json'))) try { writeJson(path.join(dir, 'inPlaceChanges.json'), diff(dir, true)); } catch {} };

function diff(dir, inPlace) {
  const manifestFile = path.join(dir, inPlace ? 'inPlaceManifest.json' : 'manifest.json');
  if (!fs.existsSync(manifestFile)) return [];
  const job = readJson(path.join(dir, 'job.json')), before = readJson(manifestFile);
  const target = inPlace ? job.cwd : path.join(dir, 'work');
  if (!fs.existsSync(target)) return [];
  const now = walkHashes(target);
  if (!inPlace) for (const f of INTERNAL) { now.delete(f); delete before[f]; }
  const mark = inPlace ? { inPlace: true } : {};
  const conflict = rel => { if (inPlace) return false; const p = path.join(job.cwd, rel); return (fs.existsSync(p) ? hash(fs.readFileSync(p)) : undefined) !== before[rel]; };
  const out = [];
  for (const [f, h] of now) if (before[f] !== h) out.push({ file: f, change: before[f] ? 'modified' : 'added', conflict: conflict(f), ...mark });
  for (const f of Object.keys(before)) if (!now.has(f)) out.push({ file: f, change: 'deleted', conflict: conflict(f), ...mark });
  return out;
}

export function jobDir(id) {
  if (!/^[a-f0-9]{12}$/.test(id)) throw new Error('Invalid job_id');
  const d = path.join(JOBS, id);
  if (!fs.existsSync(path.join(d, 'job.json'))) throw new Error('Job not found');
  return d;
}

const launch = id => spawn(process.execPath, [fileURLToPath(import.meta.url), 'run', id], { detached: true, stdio: 'ignore', windowsHide: true, cwd: HOME }).unref();

function openLiveWindow(id) {
  if (process.platform !== 'win32' || process.env.WINGMAN_NO_WINDOW) return;
  if (!loadConfig().showLiveWindow) return;
  try {
    const watch = path.join(HERE, 'watch.mjs');
    // `cmd /c start` reliably opens a visible console window for the watcher,
    // even when this process was launched detached with no console of its own.
    spawn('cmd.exe', ['/c', 'start', `Wingman LIVE ${id}`, process.execPath, watch, id], { detached: true, stdio: 'ignore', windowsHide: true, cwd: HERE }).unref();
  } catch {}
}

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
  if (!fs.existsSync(path.join(dir, 'manifest.json')) && !fs.existsSync(path.join(dir, 'inPlaceManifest.json'))) throw new Error('Job has no working copy');
  const ctx = readJson(path.join(dir, 'context.json'), []);
  ctx.push({ role: 'user', text: job.prompt }, { role: 'assistant', text: job.output || '' });
  writeJson(path.join(dir, 'context.json'), ctx);
  fs.rmSync(path.join(dir, 'stop'), { force: true });
  writeJson(path.join(dir, 'job.json'), { ...job, prompt: redact(prompt), status: 'queued', pid: undefined, notified: false, notifiedReplies: undefined, output: '', attempts: [], resuming: true });
  launch(id);
  return { id };
}

const alive = pid => { if (!pid) return true; try { process.kill(pid, 0); return true; } catch { return false; } };
export function getJob(id) {
  const dir = jobDir(id), job = readJson(path.join(dir, 'job.json'));
  if (job.status === 'running' && !alive(job.pid)) job.status = 'interrupted';
  const backup = path.join(dir, 'backup');
  return { ...job, work: job.inPlace ? job.cwd : path.join(dir, 'work'), ...(fs.existsSync(backup) && { backup }) };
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

export async function ensureProviderServices() {
  const providers = loadConfig().providers.filter(p => p.enabled !== false && installed(p));
  const started = [];
  const agyP = providers.find(p => p.type === 'agy' && p.noServer !== true);
  if (agyP) {
    try {
      const r = spawnSync(agyP.command || agyExe(), ['server', 'start'], { windowsHide: true, timeout: 15000, encoding: 'utf8' });
      started.push({ type: 'agy', ok: r.status === 0 });
    } catch (e) { started.push({ type: 'agy', ok: false, error: e.message }); }
  }
  const ocP = providers.find(p => p.type === 'opencode' && p.standalone !== true);
  if (ocP) {
    try {
      const r = spawnSync(ocP.command || opencodeExe(), ['service', 'start'], { windowsHide: true, timeout: 15000, encoding: 'utf8' });
      started.push({ type: 'opencode', ok: r.status === 0, url: (r.stdout || '').trim() || undefined });
    } catch (e) { started.push({ type: 'opencode', ok: false, error: e.message }); }
  }
  const olP = providers.find(p => p.type === 'ollama' && !p.baseUrl);
  if (olP) {
    try {
      await startOllama(true);
      started.push({ type: 'ollama', ok: true });
    } catch (e) { started.push({ type: 'ollama', ok: false, error: e.message }); }
  }
  return started;
}

async function startOllama(detached = false) {
  const up = () => fetch('http://127.0.0.1:11434/api/version', { signal: AbortSignal.timeout(2000) }).then(r => r.ok, () => false);
  if (await up()) return;
  const p = spawn('ollama', ['serve'], { windowsHide: true, stdio: 'ignore', detached });
  if (detached) p.unref(); else children.add(p);
  let failed; p.on('error', e => { failed = e; });
  for (let i = 0; i < 40 && !failed; i++) { await new Promise(r => setTimeout(r, 500)); if (await up()) return detached ? undefined : p; }
  if (!detached) p.kill();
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

async function chat(p, handoff, work, ms, log, live) {
  const base = p.type === 'ollama' ? (p.baseUrl || 'http://127.0.0.1:11434/v1') : baseOf(p);
  const key = p.apiKeyEnv && envValue(p.apiKeyEnv), end = Date.now() + ms;
  const messages = [{ role: 'user', content: handoff }];
  const writeLive = s => { if (live) try { fs.appendFileSync(live, s); } catch {} };
  for (let i = 0; i < 40; i++) {
    if (i === 0) writeLive(`[${p.name}${p.model ? ' / ' + p.model : ''}] ${say('live.waiting')}\n`);
    const r = await post(`${base}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key}` }) }, body: JSON.stringify({ model: p.model, messages, tools: TOOLS }) }, end, p.type === 'ollama' ? ms : 120000);
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 500)}`);
    const m = (await r.json()).choices?.[0]?.message;
    if (!m) throw new Error('Invalid response');
    fs.appendFileSync(log, JSON.stringify(m) + '\n');
    if (!m.tool_calls?.length) {
      if (!m.content?.trim()) throw new Error('Empty response');
      if (/"name"\s*:\s*"(list_files|read_file|write_file)"/.test(m.content)) throw new Error('Model wrote a tool call as plain text');
      writeLive(`\n${m.content.trim()}\n`);
      return m.content.trim();
    }
    messages.push({ role: 'assistant', content: m.content ?? '', tool_calls: m.tool_calls, ...(m.reasoning_content && { reasoning_content: m.reasoning_content }) });
    for (const c of m.tool_calls) {
      let argSummary = '';
      try { const a = JSON.parse(c.function.arguments || '{}'); argSummary = a.path || ''; } catch {}
      writeLive(`→ ${c.function.name}${argSummary ? ' ' + argSummary : ''}\n`);
      let content; try { content = fileTool(work, c.function.name, JSON.parse(c.function.arguments || '{}')); } catch (e) { content = `Error: ${e.message}`; }
      messages.push({ role: 'tool', tool_call_id: c.id, content });
    }
  }
  throw new Error('Tool step limit exceeded');
}

function handoff(job, messages, max, excluded, inPlace = false) {
  let hist = messages.map(m => `### ${m.role === 'user' ? 'User' : 'Assistant'}\n${m.text}`).join('\n\n');
  if (hist.length > max) hist = '[Earlier part trimmed]\n' + hist.slice(-max);
  const place = inPlace
    ? `- Edit files directly in ${job.cwd} (the real project folder, NOT a copy). Be careful with destructive changes.`
    : `- Edit files only in your current folder, using relative paths; it is a copy of the project. Treat ${job.cwd} as your current folder.`;
  const skip = inPlace ? '' : `\n- Files left out of the copy: ${excluded.slice(0, 50).join(', ') || 'none'}`;
  const header = `[Wingman] ${shortTitle(job.prompt, 70)}\n\n`;
  return `${header}# Task handoff\nThe previous assistant hit its usage limit. Complete the user's latest request.\n${place}\n- You cannot run commands. State clearly what was not tested.${skip}\n- Finish with a short summary of what is done and what remains, in the language of the latest request.\n\n## Latest request\n${job.prompt.slice(-max)}\n\n## Conversation history\n${hist}\n`;
}

const PERMISSIONS = [['*', '*', 'deny'], ['read', '*', 'allow'], ['glob', '*', 'allow'], ['grep', '*', 'allow'], ['edit', '*', 'allow'], ['edit', '*opencode.json*', 'deny'], ['external_directory', '*', 'deny']].map(([action, resource, effect]) => ({ action, resource, effect }));

const agySettings = (cwd, inPlace = false, allowCommands = false, handoffDir = null, secrets = []) => {
  const norm = p => path.resolve(p).replaceAll('\\', '/');
  const deny = [...(allowCommands ? [] : ['command(*)']), 'execute_url(*)', 'read_url(*)', 'download_url(*)', 'mcp(*)'];
  const allow = [];
  if (inPlace) {
    allow.push(`read_file(${norm(cwd)})`, `write_file(${norm(cwd)})`);
    let room = 12000;
    for (const rel of secrets) { const p = norm(path.join(cwd, rel)), rules = [`read_file(${p})`, `write_file(${p})`]; if ((room -= p.length * 2 + 40) < 0) break; deny.push(...rules); }
    if (handoffDir) allow.push(`read_file(${norm(handoffDir)})`);
  } else {
    const paths = [...new Set([os.tmpdir(), real(os.tmpdir()), cwd, ...loadConfig().roots])].filter(p => !inside(path.resolve(p), HOME)).map(norm);
    deny.push(...paths.flatMap(p => [`read_file(${p})`, `write_file(${p})`]));
  }
  return JSON.stringify({ permissions: { ...(allow.length ? { allow } : {}), deny } });
};

const shortTitle = (text, max = 72) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim() || 'Wingman task';
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
};

const agyAppDataDir = () => process.env.ANTIGRAVITY_APP_DATA_DIR || path.join(os.homedir(), '.gemini', 'antigravity-cli');

function readAgyTranscript(conversationId) {
  const f = path.join(agyAppDataDir(), 'brain', conversationId, '.system_generated', 'logs', 'transcript.jsonl');
  if (!fs.existsSync(f)) return '';
  let last = '';
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      if (e.role === 'assistant' || e.type === 'agent_response' || e.type === 'assistant') {
        const t = typeof e.content === 'string' ? e.content : typeof e.text === 'string' ? e.text : Array.isArray(e.content) ? e.content.filter(x => x.type === 'text').map(x => x.text).join('\n') : '';
        if (t.trim()) last = t.trim();
      }
    } catch {}
  }
  return last;
}

async function runAgyConversationApi(p, promptText, ms, log, job, save, live) {
  const writeLive = s => { if (live) try { fs.appendFileSync(live, s); } catch {} };
  const addr = process.env.ANTIGRAVITY_LS_ADDRESS, csrf = process.env.ANTIGRAVITY_CSRF_TOKEN;
  const call = async (method, body) => {
    const r = await fetch(`http://${addr}/product.v1.ConversationService/${method}`, {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: { 'content-type': 'application/json', 'Connect-Protocol-Version': '1', 'x-antigravity-csrf-token': csrf },
      body: JSON.stringify(body)
    });
    if (!r.ok) throw new Error(`ConversationService/${method} HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return r.json();
  };
  const body = {
    title: `[Wingman] ${shortTitle(job.prompt, 60)}`,
    tags: ['wingman', job.id],
    prompt: [{ text: promptText }],
    ...(p.model ? { model: p.model } : {}),
    ...(process.env.ANTIGRAVITY_PROJECT_ID ? { projectId: process.env.ANTIGRAVITY_PROJECT_ID } : {})
  };
  const created = await call('CreateConversation', body);
  const id = created?.conversation?.id;
  if (!id) throw new Error('ConversationService did not return conversation.id');
  save({ conversationId: id, conversationCmd: `agy --conversation ${id}`, conversationApi: true });
  fs.appendFileSync(log, `[ConversationService] created ${id}\n`);
  writeLive(`[antigravity] konusma acildi: agy --conversation ${id}\n`);
  const end = Date.now() + ms;
  let sawRunning = false, idleCount = 0, lastTranscript = '', lastState = '';
  while (Date.now() < end) {
    await new Promise(r => setTimeout(r, 1500));
    const got = await call('GetConversation', { conversationId: id });
    const state = got?.state?.runState || got?.conversation?.state?.runState;
    if (state && state !== lastState) { lastState = state; writeLive(`[antigravity] durum: ${state.replace('RUN_STATE_', '').toLowerCase()}\n`); }
    if (state === 'RUN_STATE_RUNNING' || state === 'RUN_STATE_CANCELLING') {
      sawRunning = true;
      idleCount = 0;
      const text = readAgyTranscript(id);
      if (text.length > lastTranscript.length) {
        const delta = text.slice(lastTranscript.startsWith(text.slice(0, 100)) ? lastTranscript.length : 0);
        if (delta.trim()) writeLive(delta.endsWith('\n') ? delta : delta + '\n');
        lastTranscript = text;
      }
    } else if (state === 'RUN_STATE_IDLE') {
      idleCount++;
      const text = readAgyTranscript(id);
      if (text && (sawRunning || idleCount >= 2)) return text;
      if (sawRunning || idleCount >= 4) return `Conversation ${id} finished (see agy --conversation ${id}).`;
    }
  }
  throw new Error('Timed out waiting for Antigravity conversation');
}

function runAgyCli(p, text, runDir, ms, log, live, job, save, inPlace) {
  const dir = jobDir(job.id);
  const resumeId = job.resuming && job.conversationId ? job.conversationId : null;
  const writeLive = s => { try { fs.appendFileSync(live, s); } catch {} };
  let promptArg, usedHandoff = false;
  if (resumeId) {
    promptArg = job.prompt;
  } else if (text.length <= 7000) {
    promptArg = text;
  } else {
    const hf = path.join(inPlace ? dir : runDir, 'HANDOFF.md');
    fs.writeFileSync(hf, text);
    usedHandoff = inPlace;
    promptArg = `[Wingman] ${shortTitle(job.prompt, 120)}\n\nRead the full task handoff at ${inPlace ? hf : 'HANDOFF.md'} and complete the latest request in it.`;
  }
  const exe = p.command || agyExe();
  const useNoServer = p.noServer === true;
  if (!useNoServer) {
    try { spawnSync(exe, ['server', 'start'], { windowsHide: true, timeout: 15000, stdio: 'ignore' }); } catch {}
  }
  const args = [
    ...(useNoServer ? ['--no-server'] : []),
    '--disable-slash-commands',
    '--mode', p.mode || 'accept-edits',
    '--output-format', 'stream-json',
    '--settings', agySettings(job.cwd, inPlace, !!p.allowCommands, usedHandoff ? dir : null, job.excluded),
    ...(inPlace ? ['--add-dir', job.cwd] : []),
    ...(resumeId ? ['--conversation', resumeId] : []),
    ...(p.model ? ['--model', p.model] : []),
    ...(p.args || []),
    '-p', promptArg
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd: runDir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WINGMAN_CHILD: '1' } });
    children.add(child);
    let buf = '', err = '', timedOut = false, result = null, streamed = '';
    const seenSteps = new Set();
    const handleLine = line => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let ev; try { ev = JSON.parse(trimmed); } catch { return; }
      if (ev.event === 'init' && ev.conversation_id) {
        save({ conversationId: ev.conversation_id, conversationCmd: `agy --conversation ${ev.conversation_id}`, conversationApi: false });
      } else if (ev.event === 'step_update' && ev.step_update) {
        const su = ev.step_update;
        if (su.step_type === 'agent_response' && su.text_delta) {
          streamed += su.text_delta;
          writeLive(su.text_delta);
        } else if (su.step_type && su.step_type !== 'agent_response' && su.step_type !== 'user_input' && !seenSteps.has(su.step_index)) {
          seenSteps.add(su.step_index);
          const detail = su.tool_name || su.summary || su.step_type;
          writeLive(`\n→ ${detail}\n`);
        }
      } else if (ev.event === 'result' && ev.result) {
        result = ev.result;
        if (result.conversation_id && !job.conversationId) {
          save({ conversationId: result.conversation_id, conversationCmd: `agy --conversation ${result.conversation_id}`, conversationApi: false });
        }
      }
    };
    child.stdout.setEncoding('utf8').on('data', d => {
      fs.appendFileSync(log, d);
      buf += d;
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) { handleLine(buf.slice(0, nl)); buf = buf.slice(nl + 1); }
    });
    child.stderr.setEncoding('utf8').on('data', d => { err += d; fs.appendFileSync(log, d); writeLive(d); });
    const t = setTimeout(() => { timedOut = true; killTree(child); }, ms);
    child.on('error', e => { children.delete(child); clearTimeout(t); reject(e); });
    child.on('close', code => {
      children.delete(child);
      clearTimeout(t);
      if (buf.trim()) handleLine(buf);
      if (timedOut) return reject(new Error('Timed out'));
      if (result?.status === 'ERROR') return reject(new Error(result.error || err.slice(-500) || 'Antigravity error'));
      const out = (result?.response || streamed || '').trim();
      if (code !== 0) return reject(new Error(`Exit code ${code}: ${(result?.error || err || out).slice(-500)}`));
      if (!out) {
        const denied = result?.denied_actions?.map(x => x.action).join(', ');
        return reject(new Error(denied ? `Antigravity permission denied: ${denied}` : `Empty response: ${err.slice(-500)}`));
      }
      resolve(out);
    });
  });
}

function execLive(cmd, args, cwd, ms, log, live) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WINGMAN_CHILD: '1', NO_COLOR: '1' } });
    children.add(p);
    let out = '', err = '', timedOut = false;
    p.stdout.setEncoding('utf8').on('data', raw => { const d = raw.replace(/\x1b\[[0-9;]*[A-Za-z]/g, ''); out += d; fs.appendFileSync(log, d); try { fs.appendFileSync(live, d); } catch {} });
    p.stderr.setEncoding('utf8').on('data', raw => { const d = raw.replace(/\x1b\[[0-9;]*[A-Za-z]/g, ''); err += d; fs.appendFileSync(log, d); try { fs.appendFileSync(live, d); } catch {} });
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

async function runProvider(p, text, work, ms, log, live, job, save, inPlace) {
  if (p.type === 'openai-compatible') return chat(p, text, work, ms, log, live);
  if (p.type === 'ollama') {
    if (!p.baseUrl) await startOllama(true);
    return chat(p, text, work, ms, log, live);
  }
  if (p.type === 'agy') {
    if (!inPlace) fs.mkdirSync(work, { recursive: true });
    const useApi = p.useConversationApi !== false && process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN && !(job.resuming && job.conversationId);
    if (useApi) return runAgyConversationApi(p, text, ms, log, job, save, live);
    return runAgyCli(p, text, inPlace ? job.cwd : work, ms, log, live, job, save, inPlace);
  }
  fs.writeFileSync(path.join(work, 'HANDOFF.md'), text);
  const msg = 'Read HANDOFF.md and complete the latest request in it.';
  if (p.type === 'opencode') {
    const exe = p.command || opencodeExe();
    const standalone = p.standalone === true;
    if (!standalone) {
      try { spawnSync(exe, ['service', 'start'], { windowsHide: true, timeout: 15000, stdio: 'ignore' }); } catch {}
    }
    writeJson(path.join(work, 'opencode.json'), { $schema: 'https://opencode.ai/config.json', permissions: PERMISSIONS });
    const args = ['run', ...(standalone ? ['--standalone'] : []), '--title', `[Wingman] ${shortTitle(job.prompt, 60)}`, '--model', p.model, msg];
    return execLive(exe, args, work, ms, log, live);
  }
  throw new Error(`Unknown type: ${p.type}`);
}

// Best-effort screen delivery: append the finished job's result as an
// assistant entry to the Claude session transcript, so it shows up in the
// Claude window (on reopen/next refresh) and is part of the conversation
// history for the next turn. Desktop sessions never declare MCP channel
// support, so this file-based path is the reliable one; the hook injection
// on the next prompt stays as fallback.
export function appendResultToTranscript(job) {
  if (!job.session || job.transcriptDumped) return false;
  try {
    const dir = path.join(claudeDir, 'projects');
    if (!fs.existsSync(dir)) return false;
    let file = null;
    for (const sub of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!sub.isDirectory()) continue;
      const p = path.join(dir, sub.name, `${job.session}.jsonl`);
      if (fs.existsSync(p)) { file = p; break; }
    }
    if (!file) return false;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    let lastUuid = null, template = null;
    for (let i = lines.length - 1; i >= 0 && (lastUuid === null || !template); i--) {
      if (!lines[i].trim()) continue;
      let e; try { e = JSON.parse(lines[i]); } catch { continue; }
      if (lastUuid === null && e.uuid) lastUuid = e.uuid;
      if (!template && e.type === 'assistant' && e.message?.content) template = e;
    }
    if (!template) return false;
    const provider = job.active || job.attempts?.findLast?.(a => a.ok)?.provider || job.attempts?.at(-1)?.provider || '-';
    const body = job.status === 'done' || job.output
      ? String(job.output || '').slice(-8000)
      : `Hata: ${job.error || 'is tamamlanamadi'}`;
    const text = `[Wingman] "${String(job.prompt || '').replace(/\s+/g, ' ').slice(0, 200)}" isi ${provider} saglayicisi tarafindan ${job.status === 'done' ? 'tamamlandi' : job.status}:\n\n${body}`;
    const entry = {
      ...template,
      parentUuid: lastUuid,
      uuid: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      isApiErrorMessage: undefined,
      message: { ...template.message, id: `msg_wingman_${crypto.randomUUID().replaceAll('-', '').slice(0, 24)}`, content: [{ type: 'text', text }] }
    };
    fs.appendFileSync(file, JSON.stringify(entry) + '\n');
    return true;
  } catch { return false; }
}

export const resetDelay = s => {
  const m = /resets? in ((?:\d+\s*[dhms]\s*)+)/i.exec(s);
  if (!m) return 0;
  const ms = [...m[1].matchAll(/(\d+)\s*([dhms])/gi)].reduce((t, [, n, u]) => t + n * { d: 864e5, h: 36e5, m: 6e4, s: 1e3 }[u.toLowerCase()], 0);
  return Math.min(ms, 7 * 864e5);
};

export async function run(id) {
  const dir = jobDir(id), jf = path.join(dir, 'job.json'), work = path.join(dir, 'work'), log = path.join(dir, 'log.txt'), live = path.join(dir, 'live.txt');
  const job = readJson(jf), cfg = loadConfig(), save = o => writeJson(jf, Object.assign(job, o));
  save({ status: 'running', pid: process.pid });
  const liveLine = s => { try { fs.appendFileSync(live, s); } catch {} };
  liveLine(`\n=== Wingman | ${id} | ${new Date().toLocaleTimeString()} ===\n${say('folder')}: ${job.cwd}\n${say('request')}: ${String(job.prompt || '').replace(/\s+/g, ' ').slice(0, 200)}\n`);
  openLiveWindow(id);
  const watch = setInterval(() => {
    if (!fs.existsSync(path.join(dir, 'stop'))) return;
    children.forEach(killTree);
    save({ status: 'returned', active: undefined, finished: new Date().toISOString() });
    if (job.inPlace) freezeChanges(dir);
    process.exit(0);
  }, 300);
  try {
    const messages = readJson(path.join(dir, 'context.json'), []);
    for (const p of cfg.providers) {
      if (job.provider ? p.name !== job.provider : p.enabled === false) continue;
      const until = readJson(COOLDOWN, {})[p.name];
      if (!job.provider && until > Date.now()) { job.attempts.push({ provider: p.name, error: 'cooldown' }); liveLine(`${p.name}: ${say('cooldown')}\n`); continue; }
      const missing = missingEnv(p);
      if (missing.length) { job.attempts.push({ provider: p.name, error: `${missing.join(', ')} not set` }); liveLine(`${p.name}: ${say('state.noKey')} (${missing.join(', ')})\n`); continue; }
      const inPlace = !!p.inPlace && p.type === 'agy';
      if (inPlace) {
        if (!fs.existsSync(path.join(dir, 'inPlaceManifest.json'))) {
          liveLine(`${say('live.backup')}\n`);
          try {
            const s = snapshotProject(job.cwd, cfg.maxCopyMB, path.join(dir, 'backup'));
            save({ excluded: s.excluded });
            writeJson(path.join(dir, 'inPlaceManifest.json'), s.manifest);
          } catch (e) {
            fs.rmSync(path.join(dir, 'backup'), { recursive: true, force: true });
            save({ excluded: job.excluded || [], noBackup: true });
            liveLine(`${say('live.noBackup')} ${e.message}\n`);
          }
        }
        fs.rmSync(path.join(dir, 'inPlaceChanges.json'), { force: true });
      } else if (!fs.existsSync(path.join(dir, 'manifest.json'))) {
        liveLine(`${say('live.copying')}\n`);
        fs.mkdirSync(work, { recursive: true });
        const c = copyProject(job.cwd, work, cfg.maxCopyMB);
        save({ excluded: c.excluded });
        writeJson(path.join(dir, 'manifest.json'), c.manifest);
      }
      save({ active: p.name, inPlace });
      liveLine(`\n>>> [${p.name}] ${p.model || p.type} | ${say(inPlace ? 'live.project' : 'copy')}\n`);
      try {
        const output = await runProvider(p, handoff(job, messages, p.maxContextChars || cfg.maxContextChars, job.excluded || [], inPlace), work, cfg.timeoutMinutes * 60000, log, live, job, save, inPlace);
        if (inPlace) freezeChanges(dir);
        liveLine(`\n<<< [${p.name}] ${say('job.done')}\n`);
        job.attempts.push({ provider: p.name, ok: true });
        save({ status: 'done', output: output.slice(-20000), active: undefined, resuming: undefined, finished: new Date().toISOString() });
        save({ transcriptDumped: appendResultToTranscript(job) || undefined });
        return;
      } catch (e) {
        if (inPlace) freezeChanges(dir);
        job.attempts.push({ provider: p.name, error: redact(e.message) });
        try { fs.appendFileSync(live, `\n[${say('error')} - ${p.name}] ${redact(e.message)}\n`); } catch {}
        if (/\b429\b|rate.?limit|quota|usage limit/i.test(e.message)) writeJson(COOLDOWN, { ...readJson(COOLDOWN, {}), [p.name]: Date.now() + (resetDelay(e.message) || cfg.cooldownMinutes * 60000) });
        save({});
      }
    }
    save({ status: 'failed', active: undefined, resuming: undefined, finished: new Date().toISOString() });
    save({ transcriptDumped: appendResultToTranscript(job) || undefined });
  } catch (e) {
    save({ status: 'failed', error: e.message, active: undefined, resuming: undefined, finished: new Date().toISOString() });
    save({ transcriptDumped: appendResultToTranscript(job) || undefined });
  } finally { clearInterval(watch); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === 'run') await run(process.argv[3]);
