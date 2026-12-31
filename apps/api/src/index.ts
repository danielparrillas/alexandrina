import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';

/** Formato de error único: `{ error: { code, message } }`. El panel traduce según `code`. */
export type ApiError = { error: { code: string; message: string } };

const app = new Hono<{ Bindings: Env }>()
  .notFound((c) => c.json<ApiError>({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404))
  .onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json<ApiError>(
        { error: { code: 'HTTP_ERROR', message: err.message } },
        err.status,
      );
    }
    console.error(err);
    return c.json<ApiError>({ error: { code: 'INTERNAL', message: 'Internal error' } }, 500);
  });

export type AppType = typeof app;

export default app satisfies ExportedHandler<Env>;
