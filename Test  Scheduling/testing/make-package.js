// node make-package.js - makes two files in dist/:
//   Test_Scheduling_Planner_<version>_store.zip   for the Chrome Web Store
//   Test_Scheduling_Planner_<version>.zip         a folder to hand to people: Install.cmd and the planner
// Needs shared-url.txt (one line: the address of the SHARED web app). That file and dist/ stay on this laptop.
// The owner's writer.js never goes into the package.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const from = path.join(__dirname, 'chrome-extension'), urlFile = path.join(__dirname, 'shared-url.txt');
const url = fs.existsSync(urlFile) ? fs.readFileSync(urlFile, 'utf8').trim() : '';
if (!/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(url)) { console.error('shared-url.txt is missing or is not a web app address. No package was made.'); process.exit(1); }
if (fs.readFileSync(path.join(from, 'writer.js'), 'utf8').includes(url)) { console.error("shared-url.txt holds the owner's own address, which is closed to everybody else. No package was made."); process.exit(1); }
const { version } = JSON.parse(fs.readFileSync(path.join(from, 'manifest.json'), 'utf8')), dist = path.join(__dirname, 'dist');
const name = 'Test_Scheduling_Planner_' + version, folder = path.join(dist, 'Test Scheduling Planner'), planner = path.join(folder, 'planner');
const zip = (what, to) => execFileSync('powershell', ['-NoProfile', '-Command', 'Compress-Archive -Force -Path $env:WHAT -DestinationPath $env:TO'], { env: { ...process.env, WHAT: what, TO: path.join(dist, to) } });
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(planner, { recursive: true });
for (const f of fs.readdirSync(from)) if (f !== 'writer.js') fs.copyFileSync(path.join(from, f), path.join(planner, f));
fs.writeFileSync(path.join(planner, 'writer.js'), `self.WRITER_URL = '${url}';\n`);
zip(planner + '\\*', name + '_store.zip');
fs.copyFileSync(path.join(__dirname, 'installer', 'install.html'), path.join(planner, 'install.html'));
fs.copyFileSync(path.join(__dirname, 'installer', 'Install.cmd'), path.join(folder, 'Install.cmd'));
zip(folder, name + '.zip');
console.log('Made ' + name + '.zip and ' + name + '_store.zip in ' + dist);
