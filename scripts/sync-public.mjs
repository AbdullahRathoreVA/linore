// Mirror this private repository into the public one (github.com/AbdullahRathoreVA/linore): the committed
// source, without internal notes, business documents or the daily-audit job. Runs from .githooks/pre-push,
// so every push of the private repository refreshes the public one too. Manual run: node scripts/sync-public.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

const PUBLIC = 'https://github.com/AbdullahRathoreVA/linore.git';
const WORK = 'D:/.tmp/linore-public', SNAP = 'D:/.tmp/linore-snapshot';
const EXCLUDE = [/^CLAUDE\.md$/, /^PROJECT_STATE\.md$/, /^README\.md$/, /^docs\/(BUSINESS|PRESENTATION|LAUNCH)\.md$/, /^scripts\/public\//, /^\.githooks\//, /^\.github\/workflows\/daily-audit\.yml$/];
const git = (args, cwd = '.') => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 30 }).trim();

// 1. the committed tree of HEAD (never uncommitted edits)
rmSync(SNAP, { recursive: true, force: true }); mkdirSync(SNAP, { recursive: true });
execFileSync('tar', ['-x', '-f', '-', '-C', SNAP], { input: execFileSync('git', ['archive', '--format=tar', 'HEAD'], { maxBuffer: 1 << 30 }) });
const files = git(['ls-tree', '-r', '--name-only', 'HEAD']).split('\n').filter(f => f && !EXCLUDE.some(r => r.test(f)));

// 2. a clean checkout of the public repository
if (!existsSync(join(WORK, '.git'))) { rmSync(WORK, { recursive: true, force: true }); mkdirSync(dirname(WORK), { recursive: true }); execFileSync('git', ['clone', PUBLIC, WORK], { stdio: 'inherit' }); }
try { git(['fetch', 'origin'], WORK); git(['reset', '--hard', 'origin/main'], WORK); } catch { /* new, empty repository */ }
for (const f of readdirSync(WORK)) if (f !== '.git') rmSync(join(WORK, f), { recursive: true, force: true });

// 3. copy, add the public README, commit with the private commit's message, push
for (const f of files) { mkdirSync(dirname(join(WORK, f)), { recursive: true }); cpSync(join(SNAP, f), join(WORK, f)); }
cpSync(join(SNAP, 'scripts/public/README.md'), join(WORK, 'README.md'));
git(['add', '-A'], WORK);
if (!git(['status', '--porcelain'], WORK)) { console.log('public repository already up to date'); process.exit(0); }
const who = ['-c', `user.name=${git(['config', 'user.name'])}`, '-c', `user.email=${git(['config', 'user.email'])}`];
git([...who, 'commit', '-q', '-m', git(['log', '-1', '--format=%s'])], WORK);
execFileSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: WORK, stdio: 'inherit' });
rmSync(SNAP, { recursive: true, force: true });
console.log('public repository updated');
