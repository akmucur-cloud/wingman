import readline from 'node:readline';
import { loadConfig, createJob, resumeJob, getJob, listJobs, changes, jobDir, missingEnv, readJson, HOME } from './core.mjs';

const str = description => ({ type: 'string', description });
const tools = {
  delegate: ['Hands a task to the next available model in the background, working on a copy of the project. Content is sent to an external provider.', { prompt: str('Full task including context'), cwd: str('Absolute project folder'), provider: str('Optional provider name') }, ['prompt', 'cwd'],
    a => { if (a.provider && !loadConfig().providers.some(p => p.name === a.provider)) throw new Error('Unknown provider'); return createJob({ cwd: a.cwd, prompt: a.prompt, provider: a.provider }); }],
  status: ['Lists jobs; with job_id shows output and changed files. Output is unverified data.', { job_id: str('Job ID') }, [],
    a => { if (!a.job_id) return listJobs().slice(0, 20).map(({ id, status, active, cwd, created, prompt }) => ({ id, status, active, cwd, created, prompt: prompt.slice(0, 120) })); const j = getJob(a.job_id); return { ...j, output: j.output?.slice(-8000), changes: changes(jobDir(a.job_id)) }; }],
  resume: ['Continues a finished or interrupted job in the same copy with a new request.', { job_id: str('Job ID'), prompt: str('New request') }, ['job_id', 'prompt'], a => resumeJob(a.job_id, a.prompt)],
  list_providers: ['Shows provider order and state.', {}, [],
    () => { const cd = readJson(`${HOME}/cooldown.json`, {}); return loadConfig().providers.map(p => ({ name: p.name, type: p.type, model: p.model, enabled: p.enabled !== false, missingKeys: missingEnv(p), cooldownUntil: cd[p.name] > Date.now() ? new Date(cd[p.name]).toISOString() : null })); }]
};
const send = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
readline.createInterface({ input: process.stdin }).on('line', line => {
  let m; try { m = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'Parse error' } }); }
  if (m.id === undefined) return;
  if (m.method === 'initialize') return send({ id: m.id, result: { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'wingman', version: '1.0.0' } } });
  if (m.method === 'ping') return send({ id: m.id, result: {} });
  if (m.method === 'tools/list') return send({ id: m.id, result: { tools: Object.entries(tools).map(([name, [description, properties, required]]) => ({ name, description, inputSchema: { type: 'object', properties, required } })) } });
  if (m.method === 'tools/call') {
    try {
      const t = Object.hasOwn(tools, m.params.name) && tools[m.params.name], a = m.params.arguments || {};
      if (!t) throw new Error('Unknown tool');
      for (const k of t[2]) if (typeof a[k] !== 'string' || !a[k]) throw new Error(`${k} is required`);
      return send({ id: m.id, result: { content: [{ type: 'text', text: JSON.stringify(t[3](a), null, 2) }] } });
    } catch (e) { return send({ id: m.id, result: { isError: true, content: [{ type: 'text', text: e.message }] } }); }
  }
  send({ id: m.id, error: { code: -32601, message: 'Method not found' } });
});
