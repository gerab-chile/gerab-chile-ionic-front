// Baja los OpenAPI del backend local (gerab-chile-backend: docs/contracts/05-openapi-client.md) a openapi/*.json.
// Después: npm run api:generate.
import { writeFile } from 'node:fs/promises';

const BASE = process.env.API_BASE_URL ?? 'http://localhost:3000';

for (const app of ['auth', 'operations']) {
  const url = `${BASE}/${app}/api/docs-json`;
  const response = await fetch(url).catch((error) => {
    throw new Error(`No se pudo leer ${url}. ¿Está levantado el backend? (${error.message})`);
  });
  if (!response.ok) throw new Error(`${url} respondió ${response.status}`);
  const document = await response.json();
  await writeFile(`openapi/${app}.json`, `${JSON.stringify(document, null, 2)}\n`);
  console.log(`openapi/${app}.json · ${Object.keys(document.paths).length} rutas`);
}
