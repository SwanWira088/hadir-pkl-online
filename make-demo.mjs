import fs from 'node:fs';
const read=n=>fs.readFileSync('public/'+n,'utf8');
const core=read('core.js').replace(/^export /gm,'');
const demo=read('store.js').replace(/^import .*\n/m,'').replace(/^export /gm,'');
const app=read('app.js').replace(/^import .*\n/gm,'');
const css=read('style.css');const icon='data:image/svg+xml;base64,'+Buffer.from(read('icon.svg')).toString('base64');
let html=read('index.html').replace('<link rel="stylesheet" href="style.css">',`<style>${css}</style>`).replaceAll('href="icon.svg"',`href="${icon}"`).replace('<script type="module" src="app.js"></script>',`<script type="module">\nconst firebaseConfig={};const allowDemo=true;\n${core}\n${demo}\n${app.replaceAll('src="icon.svg"',`src="${icon}"`)}\n</script>`);
fs.writeFileSync('Hadir-PKL-Demo.html',html);
