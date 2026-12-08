import fs from 'node:fs';

const read = name => fs.readFileSync('public/' + name, 'utf8');
const inlineModule = name => read(name).replace(/^import .*\n/gm, '').replace(/^export /gm, '');
const css = read('style.css');
const iconData = 'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64');
const scripts = ['core.js', 'store.js', 'ui.js', 'app.js'].map(inlineModule).join('\n');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', `<style>${css}</style>`)
  .replace('href="icon.svg"', `href="${iconData}"`)
  .replace('<script type="module" src="app.js"></script>', () => `<script type="module">\nconst firebaseConfig = {};\nconst allowDemo = true;\n${scripts.replaceAll('src="icon.svg"', `src="${iconData}"`)}\n</script>`);
fs.writeFileSync('Hadir-PKL-Demo.html', html);
console.log('Demo CerePresence diperbarui.');
