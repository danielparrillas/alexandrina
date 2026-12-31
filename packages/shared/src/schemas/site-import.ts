import { z } from 'zod';
import { siteSettingsPatchSchema } from './settings.ts';
import { sectionInputSchema } from './sections.ts';

/** Archivo de cliente para `db:import`: `{ version, settings, sections }`. */
export const siteImportSchema = z
  .strictObject({
    version: z.literal(1),
    settings: siteSettingsPatchSchema.default({}),
    sections: z.array(sectionInputSchema).default([]),
  })
  .superRefine((file, ctx) => {
    const keys = new Set<string>();
    file.sections.forEach((section, index) => {
      if (keys.has(section.key)) {
        ctx.addIssue({ code: 'custom', path: ['sections', index, 'key'], message: 'Clave repetida' });
      }
      keys.add(section.key);
    });
  });

export type SiteImport = z.output<typeof siteImportSchema>;
