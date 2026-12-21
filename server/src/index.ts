import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp, loadClean } from './app.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataFile = process.env.DATA_FILE ?? path.join(root, 'data', 'service-usage.json');
const port = Number(process.env.PORT) || 3000;

const clean = loadClean(dataFile);
const app = createApp(clean, { staticDir: path.join(root, 'dist', 'client') });

app.listen(port, () => {
  const q = clean.quality;
  console.log(`Loaded ${q.rawCount} rows, kept ${q.cleanCount} (${q.droppedCount} dropped, see /api/quality)`);
  console.log(`Dashboard running at http://localhost:${port}`);
});
