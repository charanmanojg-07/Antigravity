// node make-package.js - makes the file for the Chrome Web Store: dist/Test_Scheduling_Planner_<version>.zip
// Needs shared-url.txt (one line: the address of the SHARED web app). That file and dist/ stay on this laptop.
// The owner's writer.js never goes into the package.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const from = path.join(__dirname, 'chrome-extension'), urlFile = path.join(__dirname, 'shared-url.txt');
const url = fs.existsSync(urlFile) ? fs.readFileSync(urlFile, 'utf8').trim() : '';
if (!/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(url)) { console.error('shared-url.txt is missing or is not a web app address. No package was made.'); process.exit(1); }
if (fs.readFileSync(path.join(from, 'writer.js'), 'utf8').includes(url)) { console.error("shared-url.txt holds the owner's own address, which is closed to everybody else. No package was made."); process.exit(1); }
const { version } = JSON.parse(fs.readFileSync(path.join(from, 'manifest.json'), 'utf8')), out = path.join(__dirname, 'dist', 'Test_Scheduling_Planner_' + version);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(from)) if (f !== 'writer.js') fs.copyFileSync(path.join(from, f), path.join(out, f));
fs.writeFileSync(path.join(out, 'writer.js'), `self.WRITER_URL = '${url}';\n`);
execFileSync('powershell', ['-NoProfile', '-Command', 'Compress-Archive -Force -Path $env:PKG\\* -DestinationPath ($env:PKG + ".zip")'], { env: { ...process.env, PKG: out } });
console.log('Made ' + out + '.zip');
