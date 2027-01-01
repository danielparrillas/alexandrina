import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { LOCAL_RESOURCES, ROOT, type DeployEnv } from './deploy-env.ts';

export const API_DIR = join(ROOT, 'apps', 'api');
export const MIGRATIONS_DIR = join(ROOT, 'packages', 'shared', 'migrations');
/** Estado local de `cf` (D1, R2…), junto a `apps/api/cloudflare.config.ts`. */
export const LOCAL_STATE_DIR = join(API_DIR, '.cloudflare', 'state');

// Se llama al binario de `cf` con Node directamente, sin `cmd.exe`, para que
// funcione igual en Windows, macOS y Linux y no haya límite de 8 KB en los argumentos.
const CF_BIN = join(
  dirname(createRequire(join(API_DIR, 'package.json')).resolve('cf/package.json')),
  'bin',
  'cf',
);

/** Dónde actúa un comando: la base simulada en local o la de producción. */
export type Target = { kind: 'local' } | { kind: 'prod'; deploy: DeployEnv };

export function databaseId(target: Target): string {
  return target.kind === 'local' ? LOCAL_RESOURCES.d1DatabaseId : target.deploy.D1_DATABASE_ID;
}

function targetArgs(target: Target): string[] {
  return target.kind === 'local' ? ['--local'] : ['--mode', 'deploy'];
}

function targetEnv(target: Target): NodeJS.ProcessEnv {
  return target.kind === 'local'
    ? process.env
    : { ...process.env, CLOUDFLARE_ACCOUNT_ID: target.deploy.CLOUDFLARE_ACCOUNT_ID };
}

type RunOptions = { capture: boolean };

/**
 * Ejecuta `cf` en `apps/api`. Sin terminal en la entrada estándar, `cf` no
 * vuelve a preguntar: la confirmación ya la hicieron nuestros scripts.
 */
export function runCf(cfArgs: string[], target: Target, options: RunOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CF_BIN, ...cfArgs, ...targetArgs(target)], {
      cwd: API_DIR,
      env: targetEnv(target),
      stdio: ['ignore', options.capture ? 'pipe' : 'inherit', options.capture ? 'pipe' : 'inherit'],
    });
    let out = '';
    let err = '';
    child.stdout?.on('data', (chunk: Buffer) => (out += chunk.toString()));
    child.stderr?.on('data', (chunk: Buffer) => (err += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(`cf ${cfArgs.slice(0, 3).join(' ')} falló (código ${code}).\n${err || out}`.trim()));
    });
  });
}

/** Aplica las migraciones pendientes. Pasa `--local` siempre que el destino es local. */
export async function applyMigrations(target: Target): Promise<void> {
  await runCf(
    ['d1', 'migrations', 'apply', databaseId(target), '--dir', MIGRATIONS_DIR],
    target,
    { capture: false },
  );
}

export type Statement = { sql: string; params?: (string | number | boolean)[] };
export type Row = Record<string, unknown>;

type RawResult = {
  success: boolean;
  results?: { columns: string[]; rows: unknown[][] };
};

/**
 * Tope para el lote de un solo `cf d1 raw`. El lote viaja como argumento y
 * Windows corta la línea de comandos hacia los 32 767 caracteres; al escaparlo,
 * Node añade una barra por cada comilla o barra. Se deja margen para el resto.
 */
const MAX_BATCH_ARG = 24_000;

function argLength(value: string): number {
  return value.length + (value.match(/["\\]/g)?.length ?? 0);
}

/**
 * Ejecuta sentencias en lote con `cf d1 raw` y devuelve las filas de cada una.
 * Un lote que no cabe en la línea de comandos se envía en varias llamadas, en
 * orden; cada llamada es atómica, pero el conjunto no: si una falla, las
 * anteriores ya quedaron aplicadas.
 */
export async function d1(target: Target, statements: Statement[]): Promise<Row[][]> {
  const batch = statements.map(({ sql, params }) => ({
    sql,
    params: (params ?? []).map((value) =>
      typeof value === 'boolean' ? (value ? '1' : '0') : String(value),
    ),
  }));

  const chunks: (typeof batch)[] = [];
  let chunk: typeof batch = [];
  let size = 2;
  for (const [index, item] of batch.entries()) {
    const length = argLength(JSON.stringify(item)) + 1;
    if (length + 2 > MAX_BATCH_ARG) {
      throw new Error(`La sentencia ${index + 1} no cabe en la línea de comandos (${length} caracteres): ${item.sql.slice(0, 80)}`);
    }
    if (chunk.length > 0 && size + length > MAX_BATCH_ARG) {
      chunks.push(chunk);
      chunk = [];
      size = 2;
    }
    chunk.push(item);
    size += length;
  }
  if (chunk.length > 0) chunks.push(chunk);

  const rows: Row[][] = [];
  for (const part of chunks) {
    const output = await runCf(
      ['d1', 'raw', databaseId(target), '--batch', JSON.stringify(part)],
      target,
      { capture: true },
    );
    const start = output.indexOf('[');
    const results = JSON.parse(output.slice(start)) as RawResult[];
    for (const result of results) {
      const index = rows.length;
      if (!result.success) throw new Error(`Falló la sentencia ${index + 1}: ${statements[index]?.sql}`);
      const columns = result.results?.columns ?? [];
      rows.push(
        (result.results?.rows ?? []).map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]]))),
      );
    }
  }
  return rows;
}

export async function d1Query(target: Target, sql: string, params: Statement['params'] = []): Promise<Row[]> {
  const [rows] = await d1(target, [{ sql, params }]);
  return rows ?? [];
}

/** Describe el destino para los mensajes y la confirmación de `prod:`. */
export function describeTarget(target: Target): string[] {
  if (target.kind === 'local') return ['Base de datos local (simulada)'];
  return [
    `Cuenta de Cloudflare: ${target.deploy.CLOUDFLARE_ACCOUNT_ID}`,
    `Base D1: ${target.deploy.D1_DATABASE_NAME} (${target.deploy.D1_DATABASE_ID})`,
  ];
}
