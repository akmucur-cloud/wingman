import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HOME, readJson, loadConfig, listJobs, getJob, jobDir, changes, missingEnv, envNames, envValue, keyCheck, testKey, installed, ensureProviderServices, claudeDir, claudeJson } from './core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [mode, id, part] = process.argv.slice(2);
if (mode === 'job') {
  const j = getJob(id), dir = jobDir(id);
  const liveFile = path.join(dir, 'live.txt'), logFile = path.join(dir, 'log.txt');
  const f = fs.existsSync(liveFile) ? liveFile : fs.existsSync(logFile) ? logFile : null;
  const liveLog = f ? fs.readFileSync(f, 'utf8').slice(-12000) : '';
  console.log(JSON.stringify({ ...j, changes: part === 'live' && ['queued', 'running'].includes(j.status) ? null : changes(dir), liveLog }));
} else if (mode === 'test') {
  const p = loadConfig().providers.find(x => x.name === id);
  console.log(JSON.stringify({ name: id, ...(p ? await testKey(p) : { ok: false, message: 'missing' }) }));
} else if (mode === 'services') {
  console.log(JSON.stringify(await ensureProviderServices()));
} else {
  const settings = readJson(path.join(claudeDir, 'settings.json'), {});
  const isHook = h => { const f = h.args?.[0] || h.command?.match(/"([^"]+)"/)?.[1] || ''; return /wingman\/(?:app\/)?hook\.mjs$/.test(f.replaceAll('\\', '/')) && fs.existsSync(f) && (!h.args || fs.existsSync(h.command)); };
  const hooked = (event, ok = () => true) => !settings.disableAllHooks && (settings.hooks?.[event] || []).some(g => ok(g.matcher) && g.hooks?.some(isHook));
  const out = {
    hook: hooked('StopFailure', m => !m || m === '*' || m.split('|').includes('rate_limit')),
    notify: hooked('UserPromptSubmit'),
    claude: installed({ command: 'claude' }) || fs.existsSync(path.join(claudeDir, 'projects')),
    autoContinue: settings.autoContinueAtUsageLimit !== false,
    mcp: !!readJson(claudeJson, {}).mcpServers?.['wingman']
  };
  if (mode === 'full' && out.mcp) {
    const r = spawnSync(process.execPath, [path.join(here, 'mcp.mjs')], { input: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n', encoding: 'utf8', timeout: 8000, windowsHide: true });
    out.mcpWorks = /"list_providers"/.test(r.stdout || '');
  }
  const log = path.join(HOME, 'hook.log');
  out.lastHook = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').at(-1) : null;
  const cfg = loadConfig(), cooldown = readJson(path.join(HOME, 'cooldown.json'), {}), jobs = listJobs();
  out.resetsAt = jobs.map(j => j.resetsAt).filter(t => t > Date.now()).sort((a, b) => b - a).map(t => new Date(t).toISOString())[0] || null;
  out.roots = cfg.roots;
  out.providers = cfg.providers.map(p => {
    const missing = missingEnv(p), last = jobs.flatMap(j => j.attempts.toReversed()).find(a => a.provider === p.name && !/^cooldown$| not set$/.test(a.error || ''));
    const state = p.enabled === false ? 'off' : !installed(p) ? 'notInstalled' : missing.length ? 'noKey' : p.apiKeyEnv && keyCheck(p)?.invalid ? 'badKey' : cooldown[p.name] > Date.now() ? 'cooldown' : 'ready';
    return { name: p.name, model: p.model || '', state, until: state === 'cooldown' ? new Date(cooldown[p.name]).toISOString() : null, last: last ? (last.ok ? 'ok' : last.error.replace(/\s+/g, ' ').slice(0, 160)) : '' };
  });
  out.keys = [];
  for (const p of cfg.providers.filter(p => p.apiKeyEnv)) for (const env of envNames(p)) {
    const k = out.keys.find(x => x.env === env);
    if (k) { k.providers.push(p.name); if (p.recommended) k.recommended = p.name; }
    else out.keys.push({ env, secret: env === p.apiKeyEnv, providers: [p.name], recommended: p.recommended ? p.name : '', url: /^https:\/\//.test(p.keyUrl || '') ? p.keyUrl : '', set: !!envValue(env), check: keyCheck(p)?.message || '' });
  }
  out.jobs = jobs.slice(0, 50).map(j => ({ id: j.id, created: j.created, status: j.status, provider: j.active || j.attempts.findLast(a => a.ok)?.provider || '', prompt: j.prompt.replace(/\s+/g, ' ').slice(0, 200) }));
  console.log(JSON.stringify(out));
}
