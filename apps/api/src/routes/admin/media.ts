import { SINGLETON_ID } from '@repo/shared/db';
import { extractMediaKeys } from '@repo/shared/markdown';
import {
  MEDIA_FORMATS,
  mediaExtension,
  mediaListQuerySchema,
  mediaUploadQuerySchema,
  readSiteSettings,
} from '@repo/shared/schemas';
import { and, count, desc, eq, like, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema } from '../../db.ts';
import { apiError } from '../../lib/errors.ts';
import {
  contentDisposition,
  headMatches,
  HEAD_BYTES,
  isOffice,
  officeContentMatches,
  StreamInspector,
  zipEntryNames,
} from '../../lib/media-files.ts';
import { queryParams } from '../../lib/validate.ts';
import { requireAdmin } from '../../middleware/require-admin.ts';
import type { AppEnv } from '../../types.ts';

const m = schema.media;

export const adminMediaRoutes = new Hono<AppEnv>()
  .use(requireAdmin())
  .get('/', queryParams(mediaListQuerySchema), async (c) => {
    const db = c.var.db;
    const query = c.req.valid('query');
    const where = and(
      query.kind ? eq(m.kind, query.kind) : undefined,
      query.q ? like(m.originalName, `%${query.q.replace(/[%_]/g, '')}%`) : undefined,
    );
    const [totalRow] = await db.select({ total: count() }).from(m).where(where);
    const items = await db
      .select()
      .from(m)
      .where(where)
      .orderBy(desc(m.createdAt))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    return c.json({ page: query.page, pageSize: query.pageSize, total: totalRow?.total ?? 0, items });
  })
  /**
   * El archivo llega como cuerpo binario (no multipart) y se transmite a R2 sin
   * cargarlo completo en memoria. Nombre original y tipo van en la URL.
   */
  .post('/', queryParams(mediaUploadQuerySchema), async (c) => {
    const { name } = c.req.valid('query');
    const ext = mediaExtension(name);
    if (!ext) apiError(415, 'MEDIA_TYPE_NOT_ALLOWED', 'File type not allowed');
    const format = MEDIA_FORMATS[ext];

    const length = Number.parseInt(c.req.header('Content-Length') ?? '', 10);
    if (!Number.isFinite(length) || length <= 0) apiError(411, 'MEDIA_LENGTH_REQUIRED', 'Content-Length required');
    if (length > format.maxBytes) apiError(413, 'MEDIA_TOO_LARGE', 'File too large', { maxBytes: format.maxBytes });
    const body = c.req.raw.body;
    if (!body) apiError(400, 'BAD_REQUEST', 'Empty body');

    // La firma se comprueba con los primeros bytes, antes de empezar a escribir en R2.
    const reader = body.getReader();
    const buffered: Uint8Array[] = [];
    let bufferedBytes = 0;
    let finished = false;
    while (bufferedBytes < Math.min(HEAD_BYTES, length)) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      buffered.push(value);
      bufferedBytes += value.length;
    }
    const head = new Uint8Array(bufferedBytes);
    buffered.reduce((offset, chunk) => (head.set(chunk, offset), offset + chunk.length), 0);
    if (!headMatches(ext, head)) {
      await reader.cancel();
      apiError(400, 'MEDIA_SIGNATURE_MISMATCH', 'File contents do not match its extension');
    }

    // El resto del cuerpo se transmite a R2. Se guarda el final para revisar los ZIP de Office.
    const inspector = new StreamInspector();
    const source = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of buffered) controller.enqueue(chunk);
        if (finished) controller.close();
      },
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      cancel(reason) {
        return reader.cancel(reason);
      },
    });
    const check = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        inspector.push(chunk);
        controller.enqueue(chunk);
      },
    });

    const key = `${crypto.randomUUID()}.${ext}`;
    const fixed = new FixedLengthStream(length);
    const disposition = contentDisposition(ext, name);
    try {
      await Promise.all([
        source.pipeThrough(check).pipeTo(fixed.writable),
        c.env.MEDIA_BUCKET.put(key, fixed.readable, {
          httpMetadata: {
            contentType: format.mimeType,
            cacheControl: 'public, max-age=31536000, immutable',
            ...(disposition ? { contentDisposition: disposition } : {}),
          },
        }),
      ]);
    } catch {
      await c.env.MEDIA_BUCKET.delete(key);
      // FixedLengthStream falla si el cuerpo no mide exactamente Content-Length.
      apiError(400, 'BAD_REQUEST', 'Upload interrupted or length mismatch');
    }

    // Office: se revisa el directorio central del ZIP (carpeta del tipo y sin macros).
    if (isOffice(ext)) {
      const names = zipEntryNames(inspector.tail(), inspector.bytes);
      if (!names || !officeContentMatches(ext, names)) {
        await c.env.MEDIA_BUCKET.delete(key);
        apiError(400, 'MEDIA_SIGNATURE_MISMATCH', 'Invalid Office document or it contains macros');
      }
    }

    const [created] = await c.var.db
      .insert(m)
      .values({
        key,
        kind: format.kind,
        originalName: name,
        mimeType: format.mimeType,
        size: inspector.bytes,
        uploadedBy: c.var.user.id,
      })
      .returning();
    return c.json(created, 201);
  })
  .delete('/:id', requireAdmin(['ADMIN']), async (c) => {
    const db = c.var.db;
    const [file] = await db.select().from(m).where(eq(m.id, c.req.param('id'))).limit(1);
    if (!file) apiError(404, 'MEDIA_NOT_FOUND', 'File not found');

    // En uso: portada de un post, dentro del contenido en cualquier idioma, o en la configuración
    // (logo, favicon, imagen para redes o dentro de «Acerca de»).
    const [usedByPost] = await db
      .select({ id: schema.posts.id })
      .from(schema.posts)
      .leftJoin(schema.postTranslations, eq(schema.postTranslations.postId, schema.posts.id))
      .where(
        or(
          eq(schema.posts.coverImage, file.key),
          sql`instr(${schema.postTranslations.content}, ${`media:${file.key}`}) > 0`,
        ),
      )
      .limit(1);
    const [settingsRow] = await db
      .select({ data: schema.siteSettings.data })
      .from(schema.siteSettings)
      .where(eq(schema.siteSettings.id, SINGLETON_ID))
      .limit(1);
    const settings = readSiteSettings(settingsRow?.data ?? {});
    const usedBySettings =
      [settings.logo, settings.favicon, settings.ogImage].includes(file.key) ||
      Object.values(settings.about ?? {}).some((content) => extractMediaKeys(content).includes(file.key));
    if (usedByPost || usedBySettings) {
      apiError(409, 'MEDIA_IN_USE', 'The file is in use', { post: usedByPost?.id ?? null, settings: usedBySettings });
    }

    await c.env.MEDIA_BUCKET.delete(file.key);
    await db.delete(m).where(eq(m.id, file.id));
    return c.json({ id: file.id });
  });
