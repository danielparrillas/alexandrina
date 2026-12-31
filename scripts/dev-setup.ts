/**
 * Primera vez en local: crea los archivos de variables que falten a partir de
 * los ejemplos, genera ADMIN_AUTH_SECRET y ejecuta db:migrate y db:seed.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fail } from './lib/cli.ts';
import { ROOT } from './lib/deploy-env.ts';

const files = [
  ['apps/api/.dev.vars.example', 'apps/api/.dev.vars'],
  ['apps/web/.env.example', 'apps/web/.env'],
  ['apps/admin/.env.example', 'apps/admin/.env'],
] as const;

for (const [example, target] of files) {
  const targetPath = join(ROOT, target);
  if (existsSync(targetPath)) {
    console.log(`· ${target} ya existe; no se toca.`);
    continue;
  }
  copyFileSync(join(ROOT, example), targetPath);
  console.log(`✔ ${target} creado desde ${example}.`);
}

const devVars = join(ROOT, 'apps/api/.dev.vars');
const content = readFileSync(devVars, 'utf8');
if (/^ADMIN_AUTH_SECRET=\s*$/m.test(content)) {
  const secret = randomBytes(32).toString('base64url');
  writeFileSync(devVars, content.replace(/^ADMIN_AUTH_SECRET=\s*$/m, `ADMIN_AUTH_SECRET=${secret}`));
  console.log('✔ ADMIN_AUTH_SECRET generado.');
}

for (const command of ['migrate', 'seed']) {
  console.log(`\n→ db:${command}`);
  const result = spawnSync(process.execPath, [join(ROOT, 'scripts/db.ts'), command], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (result.status !== 0) fail(`db:${command} falló.`);
}

console.log('\n✔ Listo. Ejecuta `pnpm dev` para levantar el proyecto.');
