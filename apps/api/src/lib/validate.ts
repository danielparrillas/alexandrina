import { validator } from 'hono/validator';
import type { z } from 'zod';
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

/** Valida el cuerpo JSON con un esquema Zod de `@repo/shared`. */
export const jsonBody = <T extends z.ZodType>(schema: T) =>
  validator('json', (value) => parse(schema, value));

/** Valida los parámetros de la URL con un esquema Zod de `@repo/shared`. */
export const queryParams = <T extends z.ZodType>(schema: T) =>
  validator('query', (value) => parse(schema, value));
