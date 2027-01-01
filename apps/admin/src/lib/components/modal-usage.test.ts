// Dialog y Sheet se cierran solos (Escape, ✕, clic en el fondo). Si el padre no usa
// `bind:open`, no se entera, su `open` queda en `true` y el siguiente diálogo ya no se abre.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..', '..');

function svelteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return svelteFiles(path);
    return entry.name.endsWith('.svelte') ? [path] : [];
  });
}

// También los componentes que los envuelven y exponen su `open`.
describe('uso de Dialog y Sheet', () => {
  it('toda instancia usa bind:open', () => {
    const offenders: string[] = [];
    let count = 0;
    for (const file of svelteFiles(SRC)) {
      for (const match of readFileSync(file, 'utf8').matchAll(/<(Dialog|Sheet|ImagePreview|MediaPicker|UploadSheet|ContentScreen)\b([^>]*)>/g)) {
        count++;
        if (!/\bbind:open\b/.test(match[2] ?? '')) offenders.push(`${relative(SRC, file)}: <${match[1]}${match[2]}>`);
      }
    }
    expect(count).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });
});
