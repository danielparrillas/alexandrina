/**
 * Comandos de base de datos. Sin `--prod` actúan solo sobre la base local;
 * con `--prod` (comandos `prod:db:*`) piden escribir "prod" antes de seguir.
 *
 *   node scripts/db.ts migrate|seed|import <archivo>|create-admin|reset [--prod] [--yes]
 */
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SINGLETON_ID } from '@repo/shared/db';
import { readSiteSettings, siteImportSchema } from '@repo/shared/schemas';
import { z } from 'zod';
import { applyMigrations, d1, d1Query, describeTarget, LOCAL_STATE_DIR, type Target } from './lib/cf.ts';
import { ask, confirm, confirmProd, fail, flagValue, hasFlag, positionals, run } from './lib/cli.ts';
import { readDeployEnv, ROOT } from './lib/deploy-env.ts';
import { planImport, SEED_SECTION_KEY } from './lib/site-import.ts';

const prod = hasFlag('prod');

function getTarget(): Target {
  return prod ? { kind: 'prod', deploy: readDeployEnv() } : { kind: 'local' };
}

async function migrate(target: Target): Promise<void> {
  if (target.kind === 'prod') await confirmProd([...describeTarget(target), 'Acción: aplicar migraciones pendientes']);
  await applyMigrations(target);
  console.log('✔ Migraciones al día.');
}

/** Datos iniciales neutros. Idempotente: solo crea lo que no existe y nunca sobrescribe. */
async function seed(target: Target): Promise<void> {
  if (target.kind === 'prod') await confirmProd([...describeTarget(target), 'Acción: cargar datos iniciales neutros']);
  const settings = JSON.stringify(readSiteSettings({}));
  const sectionId = crypto.randomUUID();
  const [settingsInsert, , sectionInsert] = await d1(target, [
    {
      sql: 'INSERT INTO site_settings (id, data) VALUES (?, ?) ON CONFLICT(id) DO NOTHING RETURNING id',
      params: [SINGLETON_ID, settings],
    },
    { sql: 'INSERT INTO site_state (id) VALUES (?) ON CONFLICT(id) DO NOTHING', params: [SINGLETON_ID] },
    // La sección "General" solo se crea si todavía no hay ninguna sección.
    {
      sql: `INSERT INTO sections (id, key, icon, sort_order)
            SELECT ?, ?, 'folder', 0 WHERE NOT EXISTS (SELECT 1 FROM sections) RETURNING id`,
      params: [sectionId, SEED_SECTION_KEY],
    },
    {
      sql: `INSERT INTO section_translations (id, section_id, locale, slug, name, description)
            SELECT ?, id, 'es', 'general', 'General', 'Publicaciones generales.' FROM sections WHERE id = ?`,
      params: [crypto.randomUUID(), sectionId],
    },
    {
      sql: `INSERT INTO section_translations (id, section_id, locale, slug, name, description)
            SELECT ?, id, 'en', 'general', 'General', 'General posts.' FROM sections WHERE id = ?`,
      params: [crypto.randomUUID(), sectionId],
    },
  ]);
  console.log(
    (settingsInsert?.length ?? 0) + (sectionInsert?.length ?? 0) > 0
      ? '✔ Datos iniciales creados.'
      : '✔ Datos iniciales ya existían; no se cambió nada.',
  );
}

async function importSite(target: Target): Promise<void> {
  const [, file] = positionals();
  if (!file) fail('Indica el archivo: pnpm db:import clients/mi-cliente.json');
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), file);
  if (!existsSync(path)) fail(`No existe el archivo ${path}`);

  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    fail(`${file} no es un JSON válido.`);
  }
  const parsed = siteImportSchema.safeParse(json);
  if (!parsed.success) {
    fail(`El archivo no es válido:\n${parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  }

  if (target.kind === 'prod') {
    await confirmProd([...describeTarget(target), `Acción: importar ${file} (verás el resumen antes de aplicar)`]);
  }
  const plan = await planImport(target, parsed.data);
  console.log(`\nImportación de ${file} en: ${describeTarget(target).join(' · ')}\n`);
  for (const note of plan.notes) console.log(`  ℹ ${note}`);
  if (plan.errors.length > 0) {
    fail(`No se puede importar:\n${plan.errors.map((e) => `  - ${e}`).join('\n')}`);
  }
  if (plan.statements.length === 0) {
    console.log('✔ Sin cambios: la base ya coincide con el archivo.');
    return;
  }
  for (const line of plan.summary) console.log(`  • ${line}`);
  console.log('');

  if (!(await confirm('¿Aplicar estos cambios?'))) {
    fail('Cancelado. No se modificó nada.');
  }
  await d1(target, plan.statements);
  console.log('✔ Importación aplicada.');
}

async function createAdmin(target: Target): Promise<void> {
  const email = z
    .email()
    .transform((value) => value.toLowerCase())
    .safeParse((flagValue('email') ?? (await ask('Correo de Google: '))).trim());
  if (!email.success) fail('Correo no válido.');
  const name = (flagValue('name') ?? (await ask('Nombre: '))).trim();
  if (name.length === 0 || name.length > 120) fail('El nombre es obligatorio (máximo 120 caracteres).');

  if (target.kind === 'prod') {
    await confirmProd([...describeTarget(target), `Acción: crear el administrador ${email.data}`]);
  }
  const existing = await d1Query(target, 'SELECT role, is_active AS isActive FROM admin_users WHERE email = ?', [email.data]);
  if (existing.length > 0) fail(`Ya existe un usuario con el correo ${email.data}.`);

  // emailVerified: true para que Better Auth vincule la cuenta de Google con el
  // mismo correo en el primer acceso. Solo un ADMIN (o este comando) crea usuarios.
  await d1Query(
    target,
    `INSERT INTO admin_users (id, name, email, email_verified, role, is_active) VALUES (?, ?, ?, 1, 'ADMIN', 1)`,
    [crypto.randomUUID(), name, email.data],
  );
  console.log(`✔ Administrador ${email.data} creado. Ya puede entrar con su cuenta de Google.`);
}

/** Solo local: borra la base y la crea de nuevo. No existe en producción. */
async function reset(): Promise<void> {
  if (prod) fail('No existe prod:db:reset.');
  if (!(await confirm('Se borrará la base local con todos sus datos. ¿Continuar?'))) fail('Cancelado.');
  const d1Dir = join(LOCAL_STATE_DIR, 'v3', 'd1');
  try {
    rmSync(d1Dir, { recursive: true, force: true });
  } catch {
    fail('No se pudo borrar la base local. Detén `pnpm dev` y vuelve a intentarlo.');
  }
  const target: Target = { kind: 'local' };
  await migrate(target);
  await seed(target);
}

const commands: Record<string, () => Promise<void>> = {
  migrate: () => migrate(getTarget()),
  seed: () => seed(getTarget()),
  import: () => importSite(getTarget()),
  'create-admin': () => createAdmin(getTarget()),
  reset,
};

const [command] = positionals();
const handler = command ? commands[command] : undefined;
if (!handler) fail(`Comando desconocido. Usa: ${Object.keys(commands).join(', ')}`);
process.chdir(ROOT);
run(handler);
