import {useEffect,useState} from 'react'
import {Fingerprint,Delete} from 'lucide-react'
import {TatenLogo} from './TatenLogo'
import {verifyPin,unlockBiometric,biometricSupported} from './security'
import {getSetting} from './db'
export function LockScreen({onUnlock}:{onUnlock:()=>void}){
  const [pin,setPin]=useState(''),[msg,setMsg]=useState(''),[bio,setBio]=useState(false),[busy,setBusy]=useState(false)
  useEffect(()=>{(async()=>{setBio(await biometricSupported()&&!!await getSetting<string|null>('bio',null))})()},[])
  async function submit(p:string){
    if(busy) return; setBusy(true)
    const r=await verifyPin(p); setBusy(false); setPin('')
    if(r.ok) onUnlock(); else setMsg(r.waitMs?`Terlalu banyak percobaan. Coba lagi ${Math.ceil(r.waitMs/1000)} detik.`:'PIN salah.')
  }
  const press=(d:string)=>{ if(pin.length>=6) return; const n=pin+d; setPin(n); setMsg(''); if(n.length===6) void submit(n) }
  return (<div className="fixed inset-0 z-50 bg-canvas grid place-items-center p-6" role="dialog" aria-label="Kunci aplikasi">
    <div className="w-full max-w-xs text-center">
      <div className="flex justify-center"><TatenLogo size={56} variant="full" tagline/></div>
      <div className="mt-10 flex justify-center gap-3" aria-live="polite">{Array.from({length:6},(_,i)=>
        <span key={i} className="h-3 w-3 rounded-full border border-hair" style={{background:i<pin.length?'var(--accent)':'transparent'}}/>)}</div>
      <p className="mt-4 h-5 text-sm text-neg">{msg}</p>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {['1','2','3','4','5','6','7','8','9'].map(d=><button key={d} className="btn btn-ghost num h-14 text-xl bg-surface" onClick={()=>press(d)}>{d}</button>)}
        {bio?<button className="btn btn-ghost h-14" aria-label="Buka dengan biometrik" onClick={async()=>{if(await unlockBiometric()) onUnlock(); else setMsg('Biometrik gagal. Gunakan PIN.')}}><Fingerprint size={22} strokeWidth={1.75}/></button>:<span/>}
        <button className="btn btn-ghost num h-14 text-xl bg-surface" onClick={()=>press('0')}>0</button>
        <button className="btn btn-ghost h-14" aria-label="Hapus digit" onClick={()=>setPin(p=>p.slice(0,-1))}><Delete size={22} strokeWidth={1.75}/></button>
      </div></div></div>)
}
