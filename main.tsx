import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import App from './App'
import './index.css'
createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost')){
  const hadController=!!navigator.serviceWorker.controller;let reloaded=false
  // Versi baru aktif: muat ulang sekali agar halaman tidak memakai berkas lama yang sudah dihapus dari cache.
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadController||reloaded)return;reloaded=true;location.reload()})
  addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}))
}
