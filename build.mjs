import { cp, mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'dist');
await mkdir(out, { recursive: true });
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (entry.isDirectory() && entry.name === 'blog-covers') {
    await cp(join(root, entry.name), join(out, entry.name), { recursive: true });
  } else if (entry.isFile() && (/\.(?:html|css|js|svg|png|jpe?g|ico|webp)$/i.test(entry.name) || entry.name === 'globe-dots.json')) {
    await cp(join(root, entry.name), join(out, entry.name));
  }
}
