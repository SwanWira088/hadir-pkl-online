// Installation remains a user choice. Only the public offline notice is cached.
let installPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
window.addEventListener('appinstalled',()=>{installPrompt=null;});
export async function installCerePresence(toast){
  if(location.protocol==='file:'){toast('Buka website HTTPS atau localhost untuk memasang aplikasi.');return;}
  if(matchMedia('(display-mode: standalone)').matches||navigator.standalone){toast('CerePresence sudah dibuka sebagai aplikasi.');return;}
  if(installPrompt){const prompt=installPrompt;installPrompt=null;try{await prompt.prompt();await prompt.userChoice;}catch{toast('Gunakan menu browser untuk memasang.');}return;}
  toast('Chrome/Edge: menu browser → Instal aplikasi. iPhone: Safari → Bagikan → Tambah ke Layar Utama.');
}
export function startPWA(){if(window.allowDemo===true||location.protocol==='file:'||!('serviceWorker' in navigator))return;window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(e=>console.warn('PWA:',e.message)),{once:true});}
