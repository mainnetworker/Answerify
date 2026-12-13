const { downloadArtifact } = require('@electron/get');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

async function main() {
  try {
    console.log('Downloading Electron v34.2.0...');
    const zipPath = await downloadArtifact({
      version: '34.2.0',
      artifactName: 'electron',
    });
    console.log('Downloaded to cache:', zipPath);

    // Unzip into node_modules/electron/dist
    const distDir = path.join(__dirname, 'node_modules', 'electron', 'dist');
    if (!fs.existsSync(distDir)) fs.mkdirSync(distDir, { recursive: true });

    // Use 7zip or PowerShell to extract
    execSync(`powershell -Command "Expand-Archive -Force '${zipPath}' '${distDir}'"`, { stdio: 'inherit' });
    console.log('Extracted to:', distDir);

    // Write path.txt
    const pathTxt = path.join(__dirname, 'node_modules', 'electron', 'path.txt');
    fs.writeFileSync(pathTxt, 'electron.exe');
    console.log('Done! path.txt written.');
  } catch (err) {
    console.error('Failed:', err.message);
    process.exit(1);
  }
}

main();
