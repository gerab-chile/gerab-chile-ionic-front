// Live reload en Android/iOS: levanta `ng serve`, espera a que responda y lanza la app con Capacitor.
// Ctrl+C cierra todo (el servidor no queda vivo en segundo plano).
// Uso: node scripts/mobile-live.mjs <android|ios> [puerto]
import { spawn } from 'node:child_process';
import net from 'node:net';

const platform = process.argv[2];
const port = Number(process.argv[3] ?? 4200);

if (!['android', 'ios'].includes(platform)) {
  console.error('Uso: node scripts/mobile-live.mjs <android|ios> [puerto]');
  process.exit(1);
}

const isPortOpen = () =>
  new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
  });

if (await isPortOpen()) {
  console.error(`\nEl puerto ${port} ya está en uso (¿un "ng serve" anterior sigue abierto?).`);
  console.error(`Ciérralo con:  kill $(lsof -ti tcp:${port})\n`);
  process.exit(1);
}

const children = [];
const run = (command, args) => {
  const child = spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  children.push(child);
  return child;
};

const shutdown = (code = 0) => {
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
  process.exit(code);
};
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

const server = run('npx', ['ng', 'serve', 'main', '--host', '0.0.0.0', '--port', String(port)]);
server.on('exit', (code) => shutdown(code ?? 1));

while (!(await isPortOpen())) await new Promise((resolve) => setTimeout(resolve, 500));

// En Android el emulador ve "localhost" de la Mac gracias a adb reverse (--forwardPorts).
const capArgs = ['cap', 'run', platform, '--live-reload', '--host', 'localhost', '--port', String(port)];
// Con live reload va la variante dev (GERAB DEV, cl.gerab.app.dev): nunca se confunde con la de producción.
if (platform === 'android') capArgs.push('--flavor', 'dev', '--forwardPorts', `${port}:${port}`);

run('npx', capArgs).on('exit', (code) => {
  if (code) return shutdown(code);
  console.log(`\nApp abierta con live reload. Los cambios se ven al guardar. Ctrl+C para terminar.\n`);
});
