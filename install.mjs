import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (+process.versions.node.split('.')[0] < 20) { console.error('Node.js 20+ is required: https://nodejs.org'); process.exit(1); }
const { HOME, readJson, claudeDir, claudeJson } = await import('./core.mjs');
const slash = p => p.replaceAll('\\', '/');
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), removing = args.includes('uninstall');
const app = args.includes('--in-place') ? here : path.join(HOME, 'app');
const bundled = path.join(HOME, 'node', 'node.exe');
const node = path.resolve(process.execPath).toLowerCase() === path.resolve(bundled).toLowerCase() ? slash(bundled) : null;
const langs = readJson(path.join(here, 'lang.json'));
const lang = [readJson(path.join(HOME, 'settings.json'), {}).lang, Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2)].find(l => langs[l]) || 'en';
const say = (key, ...a) => langs[lang][key].replace(/\{(\d)\}/g, (_, i) => a[i]);
const load = f => { if (!fs.existsSync(f)) return {}; try { return readJson(f); } catch { console.error(say('badSettings', f)); process.exit(1); } };
const store = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.wingman-tmp`, JSON.stringify(o, null, 2)); fs.renameSync(`${f}.wingman-tmp`, f); };

const settingsFile = path.join(claudeDir, 'settings.json');
const settings = load(settingsFile);
load(claudeJson);

if (!removing && app !== here) {
  fs.mkdirSync(app, { recursive: true });
  for (const f of ['core.mjs', 'hook.mjs', 'mcp.mjs', 'status.mjs', 'watch.mjs', 'SKILL.md', 'install.mjs', 'lang.json', 'wingman.ps1', 'uninstall.cmd', 'uninstall.ps1', 'LICENSE', 'README.md', 'logo.ico', 'logo.svg', 'akmucurdev.png', 'providers.json']) {
    if (f === 'providers.json' && fs.existsSync(path.join(app, f))) continue;
    fs.copyFileSync(path.join(here, f), path.join(app, f));
  }
}

const ours = h => /(?:wingman|limit-devir)\/(?:app\/)?hook\.mjs/.test(slash([h.command, ...(h.args || [])].join(' ')));
const hooks = settings.hooks ||= {};
for (const event of ['StopFailure', 'UserPromptSubmit']) {
  const kept = (hooks[event] || []).map(g => ({ ...g, hooks: (g.hooks || []).filter(h => !ours(h)) })).filter(g => g.hooks.length);
  if (!removing) kept.push({ ...(event === 'StopFailure' && { matcher: 'rate_limit' }), hooks: [{ type: 'command', ...(node ? { command: node, args: [slash(path.join(app, 'hook.mjs'))] } : { command: `node "${slash(path.join(app, 'hook.mjs'))}"` }), timeout: 15 }] });
  if (kept.length) hooks[event] = kept; else delete hooks[event];
}
if (!Object.keys(hooks).length) delete settings.hooks;
const backup = `${settingsFile}.wingman-backup`;
if (fs.existsSync(settingsFile) && !fs.existsSync(backup)) fs.copyFileSync(settingsFile, backup);
store(settingsFile, settings);

const skillDir = path.join(claudeDir, 'skills', 'wingman'), skill = path.join(skillDir, 'SKILL.md');
const skillOurs = fs.existsSync(skill) && fs.readFileSync(skill, 'utf8').includes('<!-- wingman-skill -->');
if (removing && skillOurs) {
  fs.rmSync(skill);
  if (!fs.readdirSync(skillDir).length) fs.rmdirSync(skillDir);
} else if (!removing && (skillOurs || !fs.existsSync(skillDir))) {
  fs.mkdirSync(skillDir, { recursive: true });
  fs.copyFileSync(path.join(here, 'SKILL.md'), skill);
}

const mcp = slash(path.join(app, 'mcp.mjs')), entry = () => readJson(claudeJson, {}).mcpServers?.wingman;
const current = () => { const e = entry(); return e?.args?.[0] === mcp && e.command === (node || 'node'); };
const claude = a => spawnSync(`claude mcp ${a}`, { shell: true, windowsHide: true, timeout: 30000 });
if (removing ? entry() : !current()) {
  if (entry()) claude('remove wingman -s user');
  if (!removing) claude(`add --scope user wingman -- "${node || 'node'}" "${mcp}"`);
  if (removing ? entry() : !current()) {
    const o = load(claudeJson);
    o.mcpServers ||= {};
    if (removing) delete o.mcpServers.wingman; else o.mcpServers.wingman = { type: 'stdio', command: node || 'node', args: [mcp], env: {} };
    store(claudeJson, o);
  }
}

const ps = `$d = if ($env:WINGMAN_DESKTOP) { $env:WINGMAN_DESKTOP } else { [Environment]::GetFolderPath('Desktop') }
$l = Join-Path $d 'Wingman.lnk'
if ($env:WM_REMOVE) { if (Test-Path -LiteralPath $l) { Remove-Item -LiteralPath $l }; exit }
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($l)
$s.TargetPath = "$env:SystemRoot\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"
$s.Arguments = '-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $env:WM_APP + '\\wingman.ps1"'
$s.WorkingDirectory = $env:WM_APP; $s.IconLocation = $env:WM_APP + '\\logo.ico,0'; $s.WindowStyle = 7; $s.Save()
if ($env:WM_NODE) {
  $k = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Wingman'
  [void](New-Item $k -Force)
  $u = 'powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $env:WM_APP + '\\uninstall.ps1"'
  $v = @{ DisplayName = 'Wingman'; DisplayIcon = $env:WM_APP + '\\logo.ico'; Publisher = 'akmucurdev'; DisplayVersion = '1.2.0'; InstallLocation = $env:WM_APP; UninstallString = $u }
  foreach ($n in $v.Keys) { Set-ItemProperty $k $n $v[$n] }
  foreach ($n in 'NoModify', 'NoRepair') { Set-ItemProperty $k $n 1 -Type DWord }
}
if (-not $env:WINGMAN_NO_OPEN) { Start-Process -FilePath $l }`;
const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { encoding: 'utf8', windowsHide: true, env: { ...process.env, WM_APP: path.resolve(app), WM_NODE: node ? '1' : '', WM_REMOVE: removing ? '1' : '' } });
if (r.status) console.error(r.stderr);
console.log(removing ? say('uninstalled', HOME) : say('installed'));
