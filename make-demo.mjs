import fs from 'node:fs';

const read = name => fs.readFileSync('public/' + name, 'utf8');

function inlineModule(name) {
  let code = read(name).replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*\n?/gm, '');
  const exported = new Set();

  code = code
    .replace(/^export\s+(?:async\s+)?function\s+([a-zA-Z0-9_$]+)/gm, (m, fnName) => {
      exported.add(fnName);
      return m.replace(/^export\s+/, '');
    })
    .replace(/^export\s+(?:const|let|var)\s+([a-zA-Z0-9_$]+)/gm, (m, varName) => {
      exported.add(varName);
      return m.replace(/^export\s+/, '');
    })
    .replace(/^export\s*\{([^}]+)\};?\s*$/gm, (_, list) => {
      list.split(',').forEach(item => {
        const parts = item.trim().split(/\s+as\s+/);
        if (parts[0]) exported.add((parts[1] || parts[0]).trim());
      });
      return '';
    })
    .replace(/^export\s+default\s+/gm, 'const _default = ');

  const expose = [...exported].map(id => `window.${id} = ${id};`).join('\n  ');
  return `(async () => {\n${code}\n  ${expose}\n})();`;
}

const iconData = 'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64');
const scripts = ['core.js', 'profile.js', 'expansion-core.js', 'expansion-store.js', 'excel.js', 'expansion-ui.js', 'pwa.js', 'store.js', 'ui.js', 'theme.js', 'workspace.js', 'app.js']
  .map(inlineModule)
  .join('\n');

const html = read('index.html')
  .replace(/<link rel="stylesheet" href="style.css[^"]*">/, () => `<style>${read('style.css')}</style>`)
  .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g,'')
  .replace('href="icon.svg"', `href="${iconData}"`)
  .replace(
    /<script type="module" src="app.js[^"]*"><\/script>/,
    () => `<script type="module">\nwindow.firebaseConfig = {};\nwindow.allowDemo = true;\n${scripts.replaceAll('src="icon.svg"', `src="${iconData}"`)}\n</script>`
  );

fs.writeFileSync('Hadir-PKL-Demo.html', html);
console.log('Demo CerePresence V4.0 berhasil diperbarui.');
