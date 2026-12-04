// Build de Netlify para los cuatro sitios: landing y app, cada uno en production (rama master) y develop.
// Uso (en netlify.toml): node scripts/netlify-build.mjs app | landing
// El ambiente sale de la rama que publica Netlify (variable BRANCH): master → production; cualquier otra → develop.
// Así sirve igual si la rama develop es la de producción de su propio sitio (dev.gerab.cl, app-dev.gerab.cl) o un
// branch deploy. GERAB_ENV=production|develop lo fuerza.
import { execFileSync } from 'node:child_process';
import { copyFileSync, writeFileSync } from 'node:fs';

const target = process.argv[2];
if (target !== 'app' && target !== 'landing') {
  console.error('Uso: node scripts/netlify-build.mjs app | landing');
  process.exit(1);
}

const env = process.env.GERAB_ENV ?? (process.env.BRANCH === 'master' ? 'production' : 'develop');
const project = target === 'app' ? 'main' : 'landing';
const configuration = env === 'production' ? 'production' : target === 'app' ? 'development' : 'develop';
const out = `dist/${project}/browser`;

console.log(`GERAB · ${target} · ambiente ${env} (rama ${process.env.BRANCH ?? 'local'}) · ng build ${project} --configuration ${configuration}`);
execFileSync('npx', ['ng', 'build', project, '--configuration', configuration], { stdio: 'inherit' });

// La landing manda /api al backend de su ambiente (mismo origen, sin CORS).
if (target === 'landing') copyFileSync(`projects/landing/_redirects.${env}`, `${out}/_redirects`);

// Develop no se indexa en buscadores.
if (env !== 'production') writeFileSync(`${out}/_headers`, '/*\n  X-Robots-Tag: noindex, nofollow\n');
