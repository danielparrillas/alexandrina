/**
 * Despliegue a producción.
 *   node scripts/deploy.ts api   → prod:api:deploy: despliega solo la API.
 *   node scripts/deploy.ts all   → prod:deploy: typecheck, test, migraciones y API.
 * Pregunta una sola vez y se detiene al primer error.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { applyMigrations, describeTarget, runCf, type Target } from './lib/cf.ts';
import { confirmProd, fail, positionals, run } from './lib/cli.ts';
import { DEPLOY_SECRETS_FILE, readDeployEnv, ROOT } from './lib/deploy-env.ts';

function pnpmStep(script: string): void {
  console.log(`\n→ pnpm ${script}`);
  // `shell: true` permite ejecutar pnpm.cmd en Windows; el argumento es fijo.
  const result = spawnSync('pnpm', ['run', script], { cwd: ROOT, stdio: 'inherit', shell: true });
  if (result.status !== 0) fail(`pnpm ${script} falló; no se desplegó nada.`);
}

async function deployApi(target: Target): Promise<void> {
  console.log('\n→ Desplegando la API');
  // Los secretos viajan con la versión. Sin el archivo, la versión conserva los ya cargados.
  const secrets = existsSync(DEPLOY_SECRETS_FILE) ? ['--secrets-file', DEPLOY_SECRETS_FILE] : [];
  if (secrets.length === 0) {
    console.log('  (sin .env.secrets: se conservan los secretos ya cargados; el primer despliegue los necesita)');
  }
  await runCf(['deploy', ...secrets], target, { capture: false });
  console.log('✔ API desplegada.');
}

run(async () => {
  const [mode] = positionals();
  if (mode !== 'api' && mode !== 'all') fail('Usa: node scripts/deploy.ts api|all');

  const deploy = readDeployEnv();
  const target: Target = { kind: 'prod', deploy };
  await confirmProd([
    ...describeTarget(target),
    `Worker: ${deploy.API_WORKER_NAME} (https://${deploy.API_DOMAIN})`,
    `Secretos: ${existsSync(DEPLOY_SECRETS_FILE) ? 'se suben desde .env.secrets' : 'sin cambios'}`,
    mode === 'all'
      ? 'Acción: typecheck, test, migraciones remotas y despliegue de la API'
      : 'Acción: desplegar la API',
  ]);

  if (mode === 'all') {
    pnpmStep('typecheck');
    pnpmStep('test');
    console.log('\n→ Migraciones remotas');
    await applyMigrations(target);
  }
  await deployApi(target);
});
