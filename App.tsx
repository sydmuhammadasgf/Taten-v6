import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {House,ArrowLeftRight,ChartColumn,Wallet,Target,CalendarDays,Landmark,FileText,ShieldCheck,Settings as Cog,Calculator,Eye,EyeOff,Ellipsis,X,Repeat,BookOpen,Clock3,Globe2,ShieldAlert,type LucideIcon} from 'lucide-react'
import {TatenLogo,Splash} from './TatenLogo'
import {ErrorBoundary} from './ErrorBoundary'
import {LockScreen} from './LockScreen'
import {getSetting,setSetting} from './db'
import {Hide,Home,Transactions,Wallets,Planning,Assets,CalendarPage,Analytics,Reports,Backup} from './Pages'
import {QuickTools} from './QuickTools'
import {SubscriptionsPage,NotesPage,TimelinePage,IntegrityPage,ExchangePage} from './MorePages'
import {EmergencyFundPage,ForecastPage,ChallengePage,MilestonesPage} from './AdvancedPages'
import {hasLock,setPin,removeLock,biometricSupported,enrollBiometric} from './security'
import {CURRENCIES,type CurrencyCode} from './money'

type Theme='system'|'light'|'dark'|'amoled'|'sepia'|'ocean'|'sunset'|'forest'|'sakura'|'aurora'
type Ctx={theme:Theme;setTheme:(t:Theme)=>void;accent:string;setAccent:(a:string)=>void;hidden:boolean;toggleHidden:()=>void}
const AppCtx=createContext<Ctx|null>(null)
export const useApp=()=>{const c=useContext(AppCtx);if(!c) throw new Error('AppCtx hilang');return c}
export const ACCENTS=[
  {n:'Hijau',c1:'#0A9250',c2:'#14B8A6'},{n:'Biru',c1:'#2F5BEA',c2:'#06B6D4'},{n:'Ungu',c1:'#7A4E9C',c2:'#EC4899'},{n:'Jingga',c1:'#EA580C',c2:'#F43F5E'},
  {n:'Mawar',c1:'#E11D48',c2:'#F59E0B'},{n:'Tosca',c1:'#0891B2',c2:'#22C55E'},{n:'Indigo',c1:'#4F46E5',c2:'#A855F7'},{n:'Emas',c1:'#B45309',c2:'#F59E0B'},
  {n:'Tembaga',c1:'#B4532A',c2:'#F59E0B'},{n:'Grafit',c1:'#3A3A3C',c2:'#6B7280'}] as const
const THEMES:{id:Theme;label:string;p:[string,string]}[]=[
  {id:'system',label:'Otomatis',p:['#f4f6f5','#0b100d']},{id:'light',label:'Terang',p:['#f4f6f5','#07864b']},{id:'dark',label:'Gelap',p:['#0b100d','#43c982']},
  {id:'amoled',label:'AMOLED',p:['#000000','#43c982']},{id:'sepia',label:'Sepia',p:['#f3ead8','#b4532a']},{id:'ocean',label:'Samudra',p:['#07131f','#38bdf8']},
  {id:'sunset',label:'Senja',p:['#fff0e6','#f97316']},{id:'forest',label:'Hutan',p:['#08120c','#4ade80']},{id:'sakura',label:'Sakura',p:['#fdeef3','#ec4899']},{id:'aurora',label:'Aurora',p:['#0f0a1f','#a78bfa']}]
const THEME_IDS=THEMES.map(t=>t.id)

const NAV:{id:string;label:string;icon:LucideIcon;stage:number}[]=[
  {id:'home',label:'Beranda',icon:House,stage:3},{id:'tx',label:'Transaksi',icon:ArrowLeftRight,stage:3},
  {id:'analytics',label:'Analitik',icon:ChartColumn,stage:5},{id:'wallets',label:'Dompet',icon:Wallet,stage:3},
  {id:'planning',label:'Perencanaan',icon:Target,stage:4},{id:'calendar',label:'Kalender',icon:CalendarDays,stage:4},
  {id:'assets',label:'Aset',icon:Landmark,stage:4},{id:'reports',label:'Laporan',icon:FileText,stage:5},
  {id:'backup',label:'Cadangan',icon:ShieldCheck,stage:5},{id:'tools',label:'Alat hitung',icon:Calculator,stage:3},{id:'subscriptions',label:'Langganan',icon:Repeat,stage:4},{id:'notes',label:'Catatan',icon:BookOpen,stage:4},{id:'timeline',label:'Linimasa',icon:Clock3,stage:4},{id:'exchange',label:'Kurs',icon:Globe2,stage:4},{id:'integrity',label:'Integritas',icon:ShieldAlert,stage:5},{id:'emergency',label:'Dana darurat',icon:ShieldCheck,stage:3},{id:'forecast',label:'Prediksi arus kas',icon:ChartColumn,stage:3},{id:'challenge',label:'Tantangan hemat',icon:Target,stage:3},{id:'milestones',label:'Pencapaian',icon:Target,stage:3},{id:'settings',label:'Pengaturan',icon:Cog,stage:2}]
const PRIMARY=['home','tx','wallets','planning']

function applyTheme(t:Theme,a:string){
  const id=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t
  const r=document.documentElement; r.dataset.theme=id
  const ac=ACCENTS.find(x=>x.c1===a)
  if(ac){r.style.setProperty('--accent',ac.c1);r.style.setProperty('--accent2',ac.c2)}else{r.style.removeProperty('--accent');r.style.removeProperty('--accent2')}
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',getComputedStyle(r).getPropertyValue('--canvas').trim()||'#f4f6f5')
}
function SettingsPage(){
  const {theme,setTheme,accent,setAccent,hidden,toggleHidden}=useApp()
  const [msg,setMsg]=useState(''),[pin,setPinV]=useState(''),[bio,setBio]=useState(false),[hasPin,setHasPin]=useState(false),[baseCur,setBaseCur]=useState<CurrencyCode>('IDR')
  useEffect(()=>{void biometricSupported().then(setBio);void hasLock().then(setHasPin);void getSetting<string>('base','IDR').then(v=>setBaseCur(v as CurrencyCode))},[])
  return (<div className="space-y-4 max-w-lg">
    <section className="card p-5"><div className="mb-4"><TatenLogo size={44} variant="full" tagline/></div>
      <h3 className="text-sm font-semibold">Tampilan</h3>
      <p className="mt-3 text-xs text-mute">Mode tampilan</p>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5" role="group" aria-label="Mode tampilan">{THEMES.map(t=>
        <button key={t.id} aria-pressed={theme===t.id} onClick={()=>setTheme(t.id)} className="rounded-ctl border p-2 text-left text-xs" style={{borderColor:theme===t.id?'var(--accent)':'var(--hair)',background:'var(--surface)',color:theme===t.id?'var(--accent)':'var(--ink)'}}>
          <span className="block h-10 rounded-md border border-hair" style={{background:t.id==='system'?`linear-gradient(135deg,${t.p[0]} 50%,${t.p[1]} 50%)`:`linear-gradient(135deg,${t.p[0]} 55%,${t.p[1]})`}}/>
          <span className="mt-1 block">{t.label}</span></button>)}</div>
      <p className="mt-4 text-xs text-mute">Warna aksen (gradasi)</p>
      <div className="mt-2 flex flex-wrap items-center gap-3" role="group" aria-label="Warna aksen">
        <button aria-label="Aksen mengikuti mode tampilan" aria-pressed={accent===''} onClick={()=>setAccent('')} className="h-8 rounded-full border border-hair px-3 text-xs" style={{outline:accent===''?'2px solid var(--ink)':'none',outlineOffset:2}}>Otomatis</button>
        {ACCENTS.map(c=>
        <button key={c.c1} aria-label={`Aksen ${c.n}`} aria-pressed={accent===c.c1} onClick={()=>setAccent(c.c1)} className="h-8 w-8 rounded-full border border-hair"
          style={{background:`linear-gradient(135deg,${c.c1},${c.c2})`,outline:accent===c.c1?'2px solid var(--ink)':'none',outlineOffset:2}}/>)}</div></section>
    <section className="card p-5"><h3 className="text-sm font-semibold">Mata uang utama</h3>
      <p className="mt-1 text-xs text-mute">Dipakai untuk total di Beranda dan Analitik. Data per transaksi tetap dalam mata uang aslinya.</p>
      <select className="num mt-3 h-11 w-full rounded-ctl border border-hair bg-canvas px-3 text-base" aria-label="Mata uang utama" value={baseCur} onChange={async e=>{const c=e.target.value as CurrencyCode;setBaseCur(c);await setSetting('base',c)}}>{(Object.keys(CURRENCIES) as CurrencyCode[]).map(c=><option key={c} value={c}>{c} — {CURRENCIES[c].name}</option>)}</select></section>
    <section className="card p-5"><h3 className="text-sm font-semibold">Privasi & keamanan</h3>
      <button className="btn btn-ghost mt-3 w-full justify-between" onClick={toggleHidden}>Sembunyikan saldo {hidden?<EyeOff size={20} strokeWidth={1.75}/>:<Eye size={20} strokeWidth={1.75}/>}</button>
      <label className="mt-4 block text-sm text-mute" htmlFor="pin">PIN baru (6 digit)</label>
      <div className="mt-1 flex gap-2"><input id="pin" inputMode="numeric" maxLength={6} value={pin} onChange={e=>setPinV(e.target.value.replace(/\D/g,''))}
        className="num h-11 flex-1 rounded-ctl border border-hair bg-canvas px-3"/>
        <button className="btn btn-primary" disabled={pin.length!==6} style={{opacity:pin.length===6?1:.4}} onClick={async()=>{await setPin(pin);setPinV('');setHasPin(true);setMsg('PIN disimpan.')}}>{hasPin?'Ganti PIN':'Simpan PIN'}</button></div>
      {hasPin&&<button className="btn btn-ghost mt-3 w-full text-neg" onClick={async()=>{if(confirm('Nonaktifkan PIN? Aplikasi tidak akan terkunci lagi.')){await removeLock();setHasPin(false);setMsg('PIN dinonaktifkan.')}}}>Nonaktifkan PIN</button>}
      {bio&&hasPin&&<button className="btn btn-ghost mt-3 w-full" onClick={async()=>setMsg(await enrollBiometric()?'Biometrik aktif.':'Biometrik dibatalkan atau gagal.')}>Aktifkan biometrik</button>}
      <button className="btn btn-ghost mt-3 w-full" onClick={async()=>setMsg(!('Notification' in window)?'Perangkat tidak mendukung notifikasi.':(await Notification.requestPermission())==='granted'?'Pengingat tagihan aktif (muncul saat aplikasi dibuka).':'Izin notifikasi ditolak.')}>Aktifkan pengingat tagihan</button>
      <p className="mt-3 h-5 text-sm text-mute" role="status">{msg}</p></section></div>)
}
export default function App(){
  const [theme,setThemeS]=useState<Theme>(()=>{const v=localStorage.getItem('taten.theme') as Theme;return THEME_IDS.includes(v)?v:'system'})
  const [accent,setAccentS]=useState(()=>localStorage.getItem('taten.accent')||'')
  const [hidden,setHidden]=useState(false),[locked,setLocked]=useState<boolean|null>(null),[splash,setSplash]=useState(true),[online,setOnline]=useState(navigator.onLine)
  const [route,setRoute]=useState(()=>NAV.find(n=>n.id===location.hash.slice(1))?.id??'home'),[more,setMore]=useState(false)
  const hideAt=useRef(0)
  useEffect(()=>{applyTheme(theme,accent)},[theme,accent])
  useEffect(()=>{const on=()=>setOnline(true),off=()=>setOnline(false);addEventListener('online',on);addEventListener('offline',off);return()=>{removeEventListener('online',on);removeEventListener('offline',off)}},[])
  useEffect(()=>{const m=matchMedia('(prefers-color-scheme: dark)'),f=()=>theme==='system'&&applyTheme(theme,accent);m.addEventListener('change',f);return()=>m.removeEventListener('change',f)},[theme,accent])
  useEffect(()=>{(async()=>{setHidden(await getSetting('hideBalance',false));setLocked(await hasLock());setTimeout(()=>setSplash(false),700)})().catch(()=>setLocked(false))},[])
  useEffect(()=>{ // auto-lock 60 dtk setelah aplikasi di latar belakang
    const f=async()=>{if(document.hidden) hideAt.current=Date.now(); else if(hideAt.current&&Date.now()-hideAt.current>60000&&await hasLock()) setLocked(true)}
    document.addEventListener('visibilitychange',f);return()=>document.removeEventListener('visibilitychange',f)},[])
  useEffect(()=>{const f=()=>setRoute(NAV.find(n=>n.id===location.hash.slice(1))?.id??'home');addEventListener('hashchange',f);return()=>removeEventListener('hashchange',f)},[])
  const setTheme=useCallback((t:Theme)=>{localStorage.setItem('taten.theme',t);setThemeS(t)},[])
  const setAccent=useCallback((a:string)=>{localStorage.setItem('taten.accent',a);setAccentS(a)},[])
  const toggleHidden=useCallback(()=>setHidden(h=>{void setSetting('hideBalance',!h);return !h}),[])
  const ctx=useMemo(()=>({theme,setTheme,accent,setAccent,hidden,toggleHidden}),[theme,setTheme,accent,setAccent,hidden,toggleHidden])
  const go=(id:string)=>{location.hash=id;setMore(false)}
  const cur=NAV.find(n=>n.id===route)!
  const item=(n:typeof NAV[number],side?:boolean)=>{const A=n.icon,on=n.id===route
    return (<button key={n.id} onClick={()=>go(n.id)} aria-current={on?'page':undefined} className={side?'flex w-full items-center gap-3 rounded-ctl px-3 h-10 text-sm':'flex flex-1 flex-col items-center gap-1 py-2 text-[11px]'}
      style={{color:on?'var(--accent)':'var(--mute)',background:side&&on?'var(--canvas)':undefined}}><A size={side?20:22} strokeWidth={1.75}/>{n.label}</button>)}
  const body:ReactNode=({home:<Home go={go}/>,tx:<Transactions/>,analytics:<Analytics/>,wallets:<Wallets/>,planning:<Planning/>,calendar:<CalendarPage/>,assets:<Assets/>,reports:<Reports/>,backup:<Backup/>,tools:<QuickTools/>,subscriptions:<SubscriptionsPage/>,notes:<NotesPage/>,timeline:<TimelinePage/>,exchange:<ExchangePage/>,integrity:<IntegrityPage/>,emergency:<EmergencyFundPage/>,forecast:<ForecastPage/>,challenge:<ChallengePage/>,milestones:<MilestonesPage/>,settings:<SettingsPage/>} as Record<string,ReactNode>)[cur.id]
  return (<AppCtx.Provider value={ctx}><Hide.Provider value={hidden}>
    <Splash show={splash||locked===null}/>
    {locked&&<LockScreen onUnlock={()=>setLocked(false)}/>}
    <div className="flex h-full" aria-hidden={!!locked}>
      <aside className="hidden lg:flex w-64 shrink-0 flex-col gap-1 overflow-y-auto border-r border-hair bg-surface p-4">
        <div className="mb-6 px-1"><TatenLogo size={36} variant="full"/></div>{NAV.map(n=>item(n,true))}</aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-hair px-4 lg:px-8" style={{paddingTop:'env(safe-area-inset-top)'}}>
          <div className="flex items-center gap-3"><span className="lg:hidden"><TatenLogo size={28}/></span><h1 className="text-lg font-semibold tracking-tight">{cur.label}</h1><span className={`network-indicator ${online?'is-online':'is-offline'}`} aria-live="polite"><i/>{online?'Online':'Offline'}</span></div>
          <button className="btn btn-ghost h-10 w-10 p-0" aria-label={hidden?'Tampilkan saldo':'Sembunyikan saldo'} onClick={toggleHidden}>{hidden?<EyeOff size={20} strokeWidth={1.75}/>:<Eye size={20} strokeWidth={1.75}/>}</button></header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8"><ErrorBoundary key={route} name={cur.label}>{body}</ErrorBoundary></main>
        <nav className="lg:hidden flex border-t border-hair bg-surface" style={{paddingBottom:'env(safe-area-inset-bottom)'}} aria-label="Navigasi utama">
          {NAV.filter(n=>PRIMARY.includes(n.id)).map(n=>item(n))}
          <button onClick={()=>setMore(true)} className="flex flex-1 flex-col items-center gap-1 py-2 text-[11px] text-mute"><Ellipsis size={22} strokeWidth={1.75}/>Lainnya</button></nav></div></div>
    {more&&<div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={()=>setMore(false)}><div className="absolute inset-x-0 bottom-0 rounded-t-card bg-surface p-4 border-t border-hair" onClick={e=>e.stopPropagation()} style={{paddingBottom:'calc(env(safe-area-inset-bottom) + 16px)'}}>
      <div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold">Menu</span><button aria-label="Tutup" onClick={()=>setMore(false)}><X size={20} strokeWidth={1.75}/></button></div>
      <div className="grid max-h-[65vh] grid-cols-3 gap-1 overflow-y-auto">{NAV.filter(n=>!PRIMARY.includes(n.id)).map(n=>item(n))}</div></div></div>}
  </Hide.Provider></AppCtx.Provider>)
}
