import type { MiddlewareHandler } from 'hono';
import { validator } from 'hono/validator';
import type { z } from 'zod';
import type { AppEnv } from '../types.ts';
import { apiError } from './errors.ts';

function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    apiError(
      400,
      'VALIDATION',
      'Datos no válidos',
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}

/** En la URL todo llega como texto; los campos opcionales o con valor por defecto siguen siendo opcionales. */
type QueryInput<T> = { [K in keyof T]: string | string[] };

/**
 * Valida el cuerpo JSON con un esquema Zod de `@repo/shared`. El cliente tipado
 * recibe la entrada del esquema (con sus valores por defecto opcionales) y la
 * ruta, la salida ya validada.
 */
export const jsonBody = <T extends z.ZodType>(
  schema: T,
): MiddlewareHandler<AppEnv, string, { in: { json: z.input<T> }; out: { json: z.output<T> } }> =>
  // Hono deduce la entrada a partir de la salida; aquí se declaran ambas.
  validator('json', (value) => parse(schema, value)) as unknown as MiddlewareHandler<
    AppEnv,
    string,
    { in: { json: z.input<T> }; out: { json: z.output<T> } }
  >;

/** Valida los parámetros de la URL con un esquema Zod de `@repo/shared`. */
export const queryParams = <T extends z.ZodType>(
  schema: T,
): MiddlewareHandler<AppEnv, string, { in: { query: QueryInput<z.input<T>> }; out: { query: z.output<T> } }> =>
  validator('query', (value) => parse(schema, value)) as unknown as MiddlewareHandler<
    AppEnv,
    string,
    { in: { query: QueryInput<z.input<T>> }; out: { query: z.output<T> } }
  >;
