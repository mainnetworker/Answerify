/**
 * Launcher for Electron ensuring environment variables like ELECTRON_RUN_AS_NODE
 * (often leaked by Electron-based IDEs like VS Code, Cursor, or Antigravity)
 * do not force Electron to run in headless Node CLI mode.
 */
const { spawn } = require('child_process');
const electron = require('electron');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const args = process.argv.slice(2);
if (args.length === 0) {
  args.push('.');
}

const child = spawn(electron, args, {
  stdio: 'inherit',
  env,
  windowsHide: false,
});

child.on('close', (code) => {
  process.exit(code ?? 0);
});

const handleTermination = (signal) => {
  process.on(signal, () => {
    if (!child.killed) {
      child.kill(signal);
    }
  });
};

handleTermination('SIGINT');
handleTermination('SIGTERM');

