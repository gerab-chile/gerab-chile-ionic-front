// Build de Netlify para los dos proyectos del mismo repo, con un solo netlify.toml:
// - gerab-app: la app (app.gerab.cl). Es el valor por defecto.
// - gerab-landing: la landing (gerab.cl). Se reconoce por el nombre del proyecto (SITE_NAME) o por GERAB_TARGET=landing.
// Cada uno publica production desde master y develop como branch deploy (develop--gerab-app.netlify.app y
// develop--gerab-landing.netlify.app).
// Uso: node scripts/netlify-build.mjs [app | landing]  (sin argumento: GERAB_TARGET, luego SITE_NAME, y si no, app)
// El ambiente sale de la rama que publica Netlify (variable BRANCH): master → production; cualquier otra → develop.
// GERAB_ENV=production|develop lo fuerza. El resultado queda en dist/netlify, que es lo que publica netlify.toml.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, rmSync, writeFileSync } from 'node:fs';

// Sin argumento ni GERAB_TARGET, lo decide el nombre del proyecto en Netlify (SITE_NAME): «gerab-landing» → landing.
const target =
  process.argv[2] ?? process.env.GERAB_TARGET ?? (process.env.SITE_NAME?.includes('landing') ? 'landing' : 'app');
if (target !== 'app' && target !== 'landing') {
  console.error('Uso: node scripts/netlify-build.mjs [app | landing] (o GERAB_TARGET=app | landing)');
  process.exit(1);
}

const env = process.env.GERAB_ENV ?? (process.env.BRANCH === 'master' ? 'production' : 'develop');
const project = target === 'app' ? 'main' : 'landing';
const configuration = env === 'production' ? 'production' : target === 'app' ? 'development' : 'develop';
const built = `dist/${project}/browser`;
const out = 'dist/netlify';

console.log(`GERAB · ${target} · ambiente ${env} (rama ${process.env.BRANCH ?? 'local'}) · ng build ${project} --configuration ${configuration}`);
execFileSync('npx', ['ng', 'build', project, '--configuration', configuration], { stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });
cpSync(built, out, { recursive: true });

// La landing manda /api al backend de su ambiente (mismo origen, sin CORS). Va antes que las reglas de netlify.toml.
if (target === 'landing') copyFileSync(`projects/landing/_redirects.${env}`, `${out}/_redirects`);

// Develop no se indexa en buscadores.
if (env !== 'production') writeFileSync(`${out}/_headers`, '/*\n  X-Robots-Tag: noindex, nofollow\n');
