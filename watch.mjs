import fs from 'node:fs';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { jobDir, getJob, listJobs, loadConfig, changes, say } from './core.mjs';

const argId = process.argv[2] || null;
// No id: follow the newest running/queued job (or the newest job overall),
// and switch to a newer job when one starts while we watch a finished one.
const pickJob = () => {
  if (argId) return argId;
  const jobs = listJobs();
  return (jobs.find(j => ['running', 'queued'].includes(j.status)) || jobs[0])?.id || null;
};
let id = pickJob();
if (!id) { console.log(`Wingman: ${say('live.none')}`); process.exit(0); }

let dir, liveFile, logFile, offset = 0, lastFile = null, decoder = new StringDecoder('utf8');
let activeShown = null, convShown = null;
const DONE = ['done', 'failed', 'interrupted', 'returned'];

const setTitle = t => process.stdout.write(`\x1b]0;${t}\x07`);
const providerInfo = name => {
  const p = name ? loadConfig().providers.find(x => x.name === name) : null;
  return p ? `${p.name}${p.model ? ' / ' + p.model : ''} (${p.type})` : (name || '');
};
const stateText = s => { const t = say(`job.${s}`); return t === `job.${s}` ? s : t; };
const elapsed = j => {
  const from = new Date(j.created).getTime();
  return Number.isFinite(from) ? Math.max(0, Math.floor((Date.now() - from) / 1000)) : 0;
};
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function bindJob(nextId) {
  id = nextId;
  dir = jobDir(id);
  liveFile = path.join(dir, 'live.txt');
  logFile = path.join(dir, 'log.txt');
  offset = 0; lastFile = null; decoder = new StringDecoder('utf8'); activeShown = null; convShown = null;
  const j = getJob(id);
  const line = '='.repeat(68);
  console.log(line);
  console.log(`WINGMAN | ${j.id} | ${say('state')}: ${stateText(j.status)}`);
  console.log(`${say('folder')}: ${j.cwd}`);
  console.log(`${say('live.provider')}: ${providerInfo(j.active || j.attempts?.findLast?.(a => a.ok)?.provider) || say('live.pending')}`);
  if (j.conversationCmd) console.log(`${say('live.resume')}: ${j.conversationCmd}`);
  console.log(`${say('request')}: ${String(j.prompt || '').replace(/\s+/g, ' ').slice(0, 140)}`);
  console.log(line + '\n');
  activeShown = j.active || '';
  convShown = j.conversationCmd || '';
  return j;
}

try { bindJob(id); } catch (e) { console.error(e.message); process.exit(1); }

const readNew = () => {
  const file = fs.existsSync(liveFile) ? liveFile : fs.existsSync(logFile) ? logFile : null;
  if (!file) return;
  if (file !== lastFile) { lastFile = file; offset = 0; decoder = new StringDecoder('utf8'); }
  const stat = fs.statSync(file);
  if (stat.size < offset) { offset = 0; decoder = new StringDecoder('utf8'); }
  if (stat.size <= offset) return;
  const fd = fs.openSync(file, 'r');
  try {
    const len = stat.size - offset;
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, offset);
    offset = stat.size;
    process.stdout.write(decoder.write(buf));
  } finally { fs.closeSync(fd); }
};

const timer = setInterval(() => {
  let j;
  try { j = getJob(id); } catch { return; }
  if ((j.active || '') !== activeShown) {
    activeShown = j.active || '';
  }
  if ((j.conversationCmd || '') !== convShown && j.conversationCmd) {
    convShown = j.conversationCmd;
    console.log(`${say('live.resume')}: ${j.conversationCmd}\n`);
  }
  setTitle(`Wingman [${j.id}] - ${providerInfo(j.active) || stateText(j.status)} - ${mmss(elapsed(j))}`);
  readNew();
  if (DONE.includes(j.status)) {
    if (!argId) {
      const next = listJobs().find(x => x.id !== id && ['running', 'queued'].includes(x.status) && new Date(x.created) > new Date(j.created));
      if (next) {
        console.log(`\n${say('live.switch')}\n`);
        try { bindJob(next.id); } catch { /* keep watching the finished job */ }
        return;
      }
    }
    clearInterval(timer);
    readNew();
    console.log('\n' + '='.repeat(68));
    console.log(`${say('state')}: ${stateText(j.status)} | ${say('live.provider')}: ${providerInfo(j.attempts?.findLast?.(a => a.ok)?.provider) || '-'}`);
    for (const a of j.attempts || []) console.log(`  ${a.provider}: ${a.ok ? 'ok' : a.error}`);
    if (j.error) console.log(`${say('error')}: ${j.error}`);
    // Auto-status: as soon as the answer is ready, show the full result here
    // without waiting for anyone to call the MCP status tool.
    try {
      const ch = changes(dir);
      console.log(`${say('changed')} ${ch.length}`);
      for (const c of ch.slice(0, 50)) console.log(`  ${say(`change.${c.change}`)}: ${c.file}${c.conflict ? ` - ${say('conflict')}` : ''}${c.inPlace ? ` - ${say('live.project')}` : ''}`);
    } catch {}
    if (j.output) console.log(`\n${say('answer')}\n${j.output}`);
    if (j.conversationCmd) console.log(`${say('live.resume')}: ${j.conversationCmd}`);
    console.log('='.repeat(68));
    setTitle(`Wingman [${j.id}] - ${stateText(j.status)}`);
    if (process.stdin.isTTY) {
      console.log(`\n${say('live.close')}`);
      process.stdin.resume();
      process.stdin.once('data', () => process.exit(0));
    } else process.exit(0);
  }
}, 400);
