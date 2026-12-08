import { spawn, execFileSync } from 'child_process';
import net from 'net';

const FRONTEND_PORT = 5173;
const BACKEND_PORT = 3001;

function checkHostPortFree(port, host, label) {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once('error', (err) => {
      if (err && err.code === 'EADDRINUSE') {
        reject(new Error(`Port ${port} (${label}) is already in use on ${host}. Close the existing terminal/process using port ${port} and retry.`));
      } else if (err && (err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL')) {
        resolve();
      } else {
        reject(err);
      }
    });
    tester.once('listening', () => {
      tester.close(() => resolve());
    });
    tester.listen(port, host);
  });
}

async function checkPortFree(port, label) {
  await checkHostPortFree(port, '127.0.0.1', label);
  await checkHostPortFree(port, '::1', label);
}

function prefixStream(stream, label, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += String(chunk);
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) target.write(`[${label}] ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) target.write(`[${label}] ${buffer}\n`);
  });
}

function killTree(child) {
  if (!child || !child.pid || child.killed) return;
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      return;
    } catch {}
  }
  try {
    child.kill('SIGTERM');
  } catch {}
}

async function main() {
  try {
    await checkPortFree(BACKEND_PORT, 'backend');
    await checkPortFree(FRONTEND_PORT, 'frontend');
  } catch (err) {
    console.error(`\n❌ Cannot start localhost dev environment: ${err.message}`);
    process.exit(1);
  }

  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  const backend = spawn(npmCmd, ['--prefix', 'gara-bot-server', 'run', 'dev'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      PORT: String(BACKEND_PORT),
      NODE_ENV: process.env.NODE_ENV || 'development',
    },
  });

  const frontend = spawn(npmCmd, ['run', 'dev:frontend'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      VITE_API_URL: process.env.VITE_API_URL || `http://localhost:${BACKEND_PORT}`,
    },
  });

  prefixStream(backend.stdout, 'backend', process.stdout);
  prefixStream(backend.stderr, 'backend', process.stderr);
  prefixStream(frontend.stdout, 'frontend', process.stdout);
  prefixStream(frontend.stderr, 'frontend', process.stderr);

  let shuttingDown = false;
  function shutdown(exitCode = 0) {
    if (shuttingDown) return;
    shuttingDown = true;
    killTree(frontend);
    killTree(backend);
    process.exit(exitCode);
  }

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));

  backend.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[backend] exited unexpectedly with code ${code ?? 1}. Stopping frontend.`);
      shutdown(code || 1);
    }
  });

  frontend.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[frontend] exited unexpectedly with code ${code ?? 1}. Stopping backend.`);
      shutdown(code || 1);
    }
  });
}

main();
