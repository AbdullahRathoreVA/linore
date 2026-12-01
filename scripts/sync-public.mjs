// Mirrors a committed private revision to the matching public branch. Business notes and private media stay outside the mirror.
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, rmSync, cpSync, readdirSync, mkdtempSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';

const repository = 'https://github.com/AbdullahRathoreVA/linore.git';
const temp = resolve('D:/.tmp');
const mirror = join(temp, 'linore-public');
const publicRef = process.argv[2] || 'refs/heads/main';
const commit = process.argv[3] || 'HEAD';
const exclude = [/^(?:CLAUDE|PROJECT_STATE|README)\.md$/, /^docs\/(?:AI_HANDOVER|BUSINESS|PRESENTATION|LAUNCH|PROJECT_STATUS)\.md$/, /^(?:scripts\/public|\.githooks)\//, /^\.github\/workflows\/daily-audit\.yml$/];
const git = (args, cwd = '.') => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }).trim();

if (!/^refs\/heads\/[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(publicRef)) throw Error('Invalid public branch');
git(['check-ref-format', publicRef]);
const revision = git(['rev-parse', '--verify', commit + '^{commit}']);
mkdirSync(temp, { recursive: true });
const snapshot = mkdtempSync(join(temp, 'linore-mirror-'));
const safeRemove = (base, path) => {
  if (dirname(resolve(path)) !== resolve(base)) throw Error('Refusing to remove a path outside the mirror workspace');
  rmSync(path, { recursive: true, force: true });
};
try {
  const archive = execFileSync('git', ['archive', '--format=tar', revision], { maxBuffer: 128 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-f', '-', '-C', snapshot], { input: archive });
  const files = git(['ls-tree', '-r', '--name-only', revision]).split('\n').filter(f => f && !exclude.some(pattern => pattern.test(f)));
  if (!existsSync(join(mirror, '.git'))) execFileSync('git', ['clone', repository, mirror], { stdio: 'inherit' });
  if (git(['remote', 'get-url', 'origin'], mirror).replace(/\.git$/, '') !== repository.replace(/\.git$/, '')) throw Error('Unexpected public mirror remote');
  git(['fetch', 'origin'], mirror);
  const branch = 'refs/remotes/origin/' + publicRef.slice('refs/heads/'.length);
  const base = git(['branch', '-r', '--list', branch.slice('refs/remotes/'.length)], mirror) ? branch : 'origin/main';
  git(['checkout', '--detach', base], mirror);
  if (git(['status', '--porcelain'], mirror)) throw Error('Public mirror checkout has local changes');
  for (const item of readdirSync(mirror)) if (item !== '.git') safeRemove(mirror, join(mirror, item));
  for (const file of files) { mkdirSync(dirname(join(mirror, file)), { recursive: true }); cpSync(join(snapshot, file), join(mirror, file)); }
  cpSync(join(snapshot, 'scripts/public/README.md'), join(mirror, 'README.md'));
  git(['add', '-A'], mirror);
  if (git(['status', '--porcelain'], mirror)) {
    const who = ['-c', 'user.name=' + git(['config', 'user.name']), '-c', 'user.email=' + git(['config', 'user.email'])];
    git([...who, 'commit', '-q', '-m', git(['log', '-1', '--format=%s', revision])], mirror);
  }
  execFileSync('git', ['push', '-q', 'origin', 'HEAD:' + publicRef], { cwd: mirror, stdio: 'inherit' });
  console.log('Public mirror updated on ' + publicRef.slice('refs/heads/'.length));
} finally { safeRemove(temp, snapshot); }
