import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

export const args = process.argv.slice(2);

export function hasFlag(name: string): boolean {
  return args.includes(`--${name}`);
}

export function flagValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  const inline = args.find((arg) => arg.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = args.indexOf(`--${name}`);
  const next = index >= 0 ? args[index + 1] : undefined;
  return next && !next.startsWith('--') ? next : undefined;
}

/** Argumentos que no son opciones (`--algo`). */
export function positionals(): string[] {
  return args.filter((arg) => !arg.startsWith('--'));
}

/** Lee una línea de la terminal (o de una tubería). Sin entrada, responde "". */
export function ask(question: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout, terminal: Boolean(stdin.isTTY) });
  return new Promise((resolve) => {
    let answered = false;
    rl.on('close', () => {
      if (!answered) {
        stdout.write('\n');
        resolve('');
      }
    });
    rl.question(question).then(
      (answer) => {
        answered = true;
        rl.close();
        resolve(answer.trim());
      },
      () => resolve(''),
    );
  });
}

/** Pregunta sí o no. Con `--yes` responde que sí sin preguntar. */
export async function confirm(question: string): Promise<boolean> {
  if (hasFlag('yes')) return true;
  const answer = (await ask(`${question} [s/N] `)).toLowerCase();
  return answer === 's' || answer === 'si' || answer === 'sí' || answer === 'y' || answer === 'yes';
}

/**
 * Confirmación de todo comando `prod:`: muestra qué recursos se van a modificar
 * y exige escribir `prod`. En CI se omite con `--yes`.
 */
export async function confirmProd(lines: string[]): Promise<void> {
  console.log('\n⚠  Este comando modifica PRODUCCIÓN:');
  for (const line of lines) console.log(`   ${line}`);
  console.log('');
  if (hasFlag('yes')) {
    console.log('--yes: se omite la confirmación.\n');
    return;
  }
  const answer = await ask('Escribe "prod" para continuar: ');
  if (answer !== 'prod') fail('Cancelado. No se modificó nada. (En CI usa --yes.)');
  console.log('');
}

export function fail(message: string): never {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

/** Ejecuta `main` y muestra los errores sin la traza completa. */
export function run(main: () => Promise<void>): void {
  main().catch((error: unknown) => {
    fail(error instanceof Error ? error.message : String(error));
  });
}
