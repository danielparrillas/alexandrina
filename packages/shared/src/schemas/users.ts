import { z } from 'zod';

export const ADMIN_ROLES = ['ADMIN', 'EDITOR'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

const nameSchema = z.string().trim().min(1).max(120);

/** Autorizar un correo de Google. Se guarda en minúsculas y no se edita después. */
export const userCreateSchema = z.strictObject({
  email: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  name: nameSchema,
  role: z.enum(ADMIN_ROLES),
});

/** El correo no se puede cambiar: si alguien cambia de cuenta, se crea otro usuario. */
export const userUpdateSchema = z
  .strictObject({
    name: nameSchema.optional(),
    role: z.enum(ADMIN_ROLES).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nada que actualizar');
