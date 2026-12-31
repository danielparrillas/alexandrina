/**
 * Aplica las migraciones locales pendientes y levanta API, sitio y panel
 * juntos, con el nombre de cada app al inicio de cada línea de log.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fail } from './lib/cli.ts';
import { ROOT } from './lib/deploy-env.ts';

const migrate = spawnSync(process.execPath, [join(ROOT, 'scripts/db.ts'), 'migrate'], {
  cwd: ROOT,
  stdio: 'inherit',
});
if (migrate.status !== 0) fail('db:migrate falló; revisa el error de arriba.');

const apps = [
  { name: 'api', color: 36 },
  { name: 'web', color: 35 },
  { name: 'admin', color: 33 },
] as const;

const width = Math.max(...apps.map((app) => app.name.length));
const children: ChildProcess[] = [];
let stopping = false;

function stopAll(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.pid === undefined || child.exitCode !== null) continue;
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  }
  process.exit(code);
}

for (const app of apps) {
  const prefix = `\x1b[${app.color}m[${app.name.padEnd(width)}]\x1b[0m `;
  // `shell: true` permite ejecutar pnpm.cmd en Windows; los argumentos son fijos.
  const child = spawn('pnpm', ['--filter', `@repo/${app.name}`, 'run', 'dev'], {
    cwd: ROOT,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
  });
  children.push(child);
  for (const stream of [child.stdout, child.stderr]) {
    if (!stream) continue;
    createInterface({ input: stream }).on('line', (line) => console.log(prefix + line));
  }
  child.on('exit', (code) => {
    if (stopping) return;
    console.log(`${prefix}terminó con código ${code ?? 0}; se detienen las demás apps.`);
    stopAll(code ?? 1);
  });
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
