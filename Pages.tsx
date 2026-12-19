import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import {useLiveQuery} from 'dexie-react-hooks'
import {BarChart,Bar,XAxis,Tooltip,ResponsiveContainer} from 'recharts'
import {Pencil,Trash2,Download,RefreshCw,Plus} from 'lucide-react'
import {TatenLogo} from './TatenLogo'
import {db,uid,txHash,accountBalance,integrityCheck,getSetting,setSetting,logAudit,refreshRates,type Tx,type Budget} from './db'
import {CURRENCIES,type CurrencyCode,parseMinor,formatMoney,pct,convertMinor,findRate,advanceDate,periodRange} from './money'
export const Hide=createContext(false)
const CC=Object.keys(CURRENCIES) as CurrencyCode[]
const today=()=>new Date().toLocaleDateString('sv-SE')
const ago=(i:number)=>{const x=new Date();x.setDate(1);x.setMonth(x.getMonth()-i);return x.toLocaleDateString('sv-SE').slice(0,7)}
const addMonth=(d:string)=>advanceDate(d,'month')
export async function runRecurring(){const t=today()
  for(const r of await db.recurring.filter(x=>x.active&&x.next<=t).toArray()){
    await db.transaction('rw',db.tx,db.recurring,async()=>{const current=await db.recurring.get(r.id);if(!current?.active||current.next>t)return;let n=current.next
      for(let guard=0;n<=t&&guard<500;guard++){const x={...current.template,id:uid(),date:n,hash:'',recurringId:current.id,createdAt:Date.now(),updatedAt:Date.now()} as Tx;x.hash=txHash(x)
        const exists=await db.tx.where('hash').equals(x.hash).filter(q=>!q.deleted&&q.recurringId===current.id).count();if(!exists)await db.tx.add(x)
        const next=advanceDate(n,current.every,current.anchorDay);if(next<=n)throw new Error('Jadwal transaksi berulang tidak valid');n=next}
      await db.recurring.update(current.id,{next:n})})
  }}
export async function remind(){if(!('Notification' in window)||Notification.permission!=='granted')return
  const t=today();if(await getSetting<string>('remindedOn','')===t)return
  const lim=new Date(Date.now()+3*864e5).toLocaleDateString('sv-SE'),b=await db.bills.filter(x=>x.status!=='paid'&&x.dueDate<=lim).toArray()
  if(!b.length)return
  const body=`${b.length} tagihan jatuh tempo ≤ 3 hari: ${b.map(x=>x.name).join(', ')}`,opt={body,icon:'icon-192.png',tag:'taten-bills'}
  try{ // Android Chrome melarang `new Notification`; lewat service worker bila tersedia
    const reg=await navigator.serviceWorker?.getRegistration()
    if(reg)await reg.showNotification('Taten',opt);else new Notification('Taten',opt)
    await setSetting('remindedOn',t)
  }catch{/* notifikasi tidak kritis */}}
const sum=(a:number[])=>a.reduce((x,y)=>x+y,0)
const PERIOD_ID:Record<string,string>={day:'harian',week:'mingguan',month:'bulanan',year:'tahunan'}
/** Pemakaian anggaran sesuai periodenya (hari/minggu/bulan/tahun kalender), hanya mata uang & kategori yang sama. */
const budgetUsed=(b:Budget,txs:Tx[])=>{const [from,to]=periodRange(b.period,today());return sum(txs.filter(t=>!t.deleted&&t.kind==='expense'&&t.categoryId===b.categoryId&&t.currency===b.currency&&t.date>=from&&t.date<=to).map(t=>t.amountMinor))}
const inp='h-11 w-full rounded-ctl border border-hair bg-canvas px-3 text-base'
const CATS={income:['Gaji','Bonus','THR','Bisnis','Komisi','Hadiah','Dividen','Hasil investasi','Pendapatan sewa','Penjualan barang','Transfer masuk','Pemasukan lainnya'],
 expense:['Makanan dan minuman','Transportasi','Belanja','Rumah tangga','Pendidikan','Kesehatan','Hiburan dan game','Listrik','Air','Internet','Cicilan','Pajak','Gaji pegawai','Langganan','Administrasi','Donasi','Pengeluaran lainnya']}
const Box=({t,children}:{t:string;children:ReactNode})=><section className="card mb-4 p-5"><h2 className="mb-3 text-sm font-semibold">{t}</h2>{children}</section>
const Meter=({l,p,s}:{l:string;p:number;s:string})=><div className="py-2"><div className="flex justify-between text-sm"><span>{l}</span><span className="num text-mute">{s}</span></div><div className="mt-1 h-1.5 rounded-full" style={{background:'var(--hair)'}}><div className="h-full rounded-full" style={{width:p+'%',background:p>=100&&l.startsWith('Anggaran')?'var(--neg)':'var(--grad)'}}/></div></div>
const Err=({m}:{m:string})=><p className="mt-2 text-sm text-neg" role="alert">{m}</p>
const Sel=({v,set,o}:{v:string;set:(s:string)=>void;o:string[]})=><select className={inp} value={v} onChange={e=>set(e.target.value)}>{o.map(x=><option key={x}>{x}</option>)}</select>

function useBase(){
  const rates:any[]=useLiveQuery(()=>db.rates.toArray(),[])??[]
  const base=(useLiveQuery(()=>getSetting<string>('base','IDR'),[])??'IDR') as CurrencyCode
  const hasRate=(c:CurrencyCode)=>findRate(rates,c,base)!==null
  const toBase=(m:number,c:CurrencyCode)=>{if(c===base)return m;const r=findRate(rates,c,base);return r===null?0:convertMinor(m,c,base,r)}
  return {base,rates,toBase,hasRate}
}
type F={k:string;l:string;t:'text'|'money'|'date'|'select';o?:string[]}
function Crud({title,table,fields,init={},extra,guardSave,guardDelete}:{title:string;table:any;fields:F[];init?:object;extra?:(r:any)=>ReactNode;guardSave?:(orig:any,next:any)=>Promise<string|null>;guardDelete?:(r:any)=>Promise<boolean>}){
  const h=useContext(Hide),rows:any[]=useLiveQuery(()=>table.toArray(),[table])??[]
  const [f,setF]=useState<Record<string,string>>({cur:'IDR'}),[err,setErr]=useState(''),[eid,setEid]=useState('')
  const shown=rows.filter(r=>!r.archived)
  const save=async()=>{
    const cur=(f.cur||'IDR') as CurrencyCode,o:any={id:uid(),currency:cur,createdAt:Date.now(),...init}
    for(const x of fields){const v=(f[x.k]??'').trim()
      if(x.t==='money'){const m=parseMinor(v||'0',cur);if(m===null)return setErr(`${x.l} tidak valid`);o[x.k]=m}
      else if(x.t==='select')o[x.k]=v||x.o![0]
      else{if(x===fields[0]&&!v)return setErr(`${x.l} wajib diisi`);o[x.k]=v}}
    if(eid){const g=guardSave?await guardSave(rows.find(x=>x.id===eid),o):null;if(g)return setErr(g);delete o.id;delete o.createdAt;Object.keys(init).forEach(k=>delete o[k]);await table.update(eid,o);await logAudit('record.update',title,eid);setEid('')}else{const id=await table.add(o);await logAudit('record.create',title,String(id))}
    setF({cur});setErr('')}
  const edit=(r:any)=>{const d=CURRENCIES[r.currency as CurrencyCode].d,o:Record<string,string>={cur:r.currency};fields.forEach(x=>{o[x.k]=x.t==='money'?(r[x.k]/10**d).toFixed(d):String(r[x.k]??'')});setF(o);setEid(r.id)}
  return (<Box t={title}><div className="grid gap-2 sm:grid-cols-2">
    {fields.map(x=><label key={x.k} className="text-xs text-mute">{x.l}
      {x.t==='select'?<Sel v={f[x.k]??x.o![0]!} set={v=>setF(p=>({...p,[x.k]:v}))} o={x.o!}/>:
       <input className={inp+' mt-1'} type={x.t==='date'?'date':'text'} inputMode={x.t==='money'?'decimal':undefined} value={f[x.k]??''} onChange={e=>setF(p=>({...p,[x.k]:e.target.value}))}/>}</label>)}
    {fields.some(x=>x.t==='money')&&<label className="text-xs text-mute">Mata uang<Sel v={f.cur||'IDR'} set={v=>setF(p=>({...p,cur:v}))} o={CC}/></label>}</div>
    <button className="btn btn-primary mt-3" onClick={save}><Plus size={18} strokeWidth={1.75}/>{eid?'Simpan perubahan':'Tambah'}</button>{eid&&<button className="btn btn-ghost ml-2 mt-3" onClick={()=>{setEid('');setF({cur:'IDR'});setErr('')}}>Batal</button>}{err&&<Err m={err}/>}
    <div className="mt-3">{shown.length===0&&<p className="text-sm text-mute">Belum ada data.</p>}
    {shown.map(r=><div key={r.id} className="flex items-center justify-between gap-3 border-t border-hair py-3 text-sm">
      <div className="min-w-0"><div className="truncate font-medium">{r[fields[0]!.k]}</div>
        <div className="num text-mute">{fields.slice(1).map(x=>x.t==='money'?formatMoney(r[x.k],r.currency,{hidden:h}):r[x.k]).filter(Boolean).join(' · ')}</div>{extra?.(r)}</div>
      <div className="flex gap-4"><button aria-label="Ubah" onClick={()=>edit(r)}><Pencil size={18} strokeWidth={1.75}/></button><button aria-label="Hapus" onClick={async()=>{if(guardDelete&&await guardDelete(r))return;if(confirm('Hapus data ini?')){await table.delete(r.id);await logAudit('record.delete',title,r.id)}}}><Trash2 size={18} strokeWidth={1.75}/></button></div></div>)}</div></Box>)
}
function Bal({a}:{a:any}){const h=useContext(Hide),b=useLiveQuery(()=>accountBalance(a),[a.id,a.openingMinor]);return <div className="num">{b==null?'':formatMoney(b,a.currency,{hidden:h})}</div>}

export function Home({go}:{go:(p:string)=>void}){
  const h=useContext(Hide),{base,toBase,hasRate}=useBase()
  useEffect(()=>{void runRecurring();void remind()},[])
  const [per,setPer]=useState('month')
  const d=useLiveQuery(async()=>({bal:await Promise.all((await db.accounts.filter(a=>!a.archived).toArray()).map(async a=>({c:a.currency,m:await accountBalance(a)}))),
    tx:await db.tx.filter(t=>!t.deleted&&t.kind!=='transfer').toArray(),goals:await db.goals.toArray(),assets:await db.assets.toArray(),inv:await db.investments.toArray(),debts:await db.debts.toArray(),bills:await db.bills.toArray(),budgets:await db.budgets.toArray()}),[])
  if(!d) return null
  const ym=ago(0),fm=(m:number)=>formatMoney(m,base,{hidden:h})
  const wk=new Date(Date.now()-6*864e5).toLocaleDateString('sv-SE'),inP=(x:string)=>per==='day'?x===today():per==='week'?x>=wk&&x<=today():per==='year'?x.startsWith(ym.slice(0,4)):x.startsWith(ym)
  const pe=(k:string)=>sum(d.tx.filter(t=>t.kind===k&&inP(t.date)).map(t=>toBase(t.amountMinor,t.currency)))
  const mo=(k:string,m:string)=>sum(d.tx.filter(t=>t.kind===k&&t.date.startsWith(m)).map(t=>toBase(t.amountMinor,t.currency)))
  const saldo=sum(d.bal.map(b=>toBase(b.m,b.c))),sav=sum(d.goals.map(g=>toBase(g.savedMinor,g.currency)))
  const aset=sum(d.assets.map(a=>toBase(a.valueMinor,a.currency)))+sum(d.inv.map(a=>toBase(a.valueMinor,a.currency)))
  const rem=(dir:string)=>sum(d.debts.filter(x=>x.direction===dir).map(x=>toBase(x.principalMinor-x.paidMinor,x.currency)))
  const unconverted=[...new Set([...d.bal.map(x=>x.c),...d.tx.map(x=>x.currency),...d.goals.map(x=>x.currency),...d.assets.map(x=>x.currency),...d.inv.map(x=>x.currency),...d.debts.map(x=>x.currency)].filter(c=>c!==base&&!hasRate(c)))]
  const cards:[string,number][]=[['Kekayaan bersih',saldo+aset+rem('owed')-rem('owe')],['Total saldo',saldo],['Pemasukan',pe('income')],['Pengeluaran',pe('expense')],['Tabungan',sav],['Total aset',aset],['Total utang',rem('owe')]]
  const dm=10**CURRENCIES[base].d,data=[5,4,3,2,1,0].map(i=>{const m=ago(i);return {m:m.slice(5),Masuk:Math.round(mo('income',m)/dm),Keluar:Math.round(mo('expense',m)/dm)}})
  const bills=d.bills.filter(b=>b.status!=='paid').sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,3)
  return (<div className="max-w-3xl pb-20"><div className="mb-3 flex gap-2" role="group" aria-label="Periode">{[['day','Hari ini'],['week','7 hari'],['month','Bulan ini'],['year','Tahun ini']].map(([k,l])=><button key={k} aria-pressed={per===k} onClick={()=>setPer(k!)} className="btn btn-ghost h-9 flex-1 px-2 text-xs" style={per===k?{borderColor:'var(--accent)',color:'var(--accent)'}:undefined}>{l}</button>)}</div>
    {unconverted.length>0&&<p className="mb-3 rounded-ctl border border-hair bg-canvas p-3 text-xs text-mute">Kurs belum tersedia untuk {unconverted.join(', ')}. Nilai mata uang tersebut belum dimasukkan ke total konversi sampai kurs tersedia.</p>}<div className="grid grid-cols-2 gap-3">{cards.map(([l,v],i)=><div key={l} className={'card '+(i===0?'card-hero col-span-2 p-5':'card-tint p-4')}><div className="text-xs text-mute">{l}</div><div className={'num mt-1 font-semibold '+(i===0?'text-3xl tracking-tight':'text-base')}>{fm(v)}</div></div>)}</div>
    <div className="card mt-4 p-4"><div className="mb-2 text-sm font-semibold">Pemasukan & pengeluaran, 6 bulan</div>
      {d.tx.length===0?<p className="text-sm text-mute">Catat transaksi pertama untuk melihat grafik.</p>:
      <ResponsiveContainer width="100%" height={180}><BarChart data={data}><XAxis dataKey="m" tickLine={false} axisLine={false}/><Tooltip/><Bar dataKey="Masuk" fill="var(--accent)" radius={4}/><Bar dataKey="Keluar" fill="var(--accent2)" radius={4}/></BarChart></ResponsiveContainer>}</div>
    {(d.budgets.length>0||d.goals.length>0)&&<div className="card mt-4 p-4"><div className="text-sm font-semibold">Anggaran & target</div>{d.budgets.map(b=>{const used=budgetUsed(b,d.tx),p=pct(used,b.limitMinor,[0,100]);return <Meter key={b.id} l={`Anggaran ${b.categoryId} · ${PERIOD_ID[b.period]??b.period}`} p={p} s={`${formatMoney(Math.max(0,b.limitMinor-used),b.currency,{hidden:h})} tersisa`}/>})}
      {d.goals.map(g=>{const p=pct(g.savedMinor,g.targetMinor,[0,100]);return <Meter key={g.id} l={g.name} p={p} s={`${p}%`}/>})}</div>}
    <div className="card mt-4 p-4"><div className="mb-2 text-sm font-semibold">Tagihan mendatang</div>{bills.length===0&&<p className="text-sm text-mute">Tidak ada tagihan.</p>}
      {bills.map(b=><div key={b.id} className="flex justify-between py-1 text-sm"><span>{b.name}</span><span className="num text-mute">{b.dueDate}</span></div>)}</div>
    <button className="btn btn-primary fixed bottom-24 right-4 shadow-none lg:bottom-8 lg:right-8" onClick={()=>go('tx')}><Plus size={18} strokeWidth={1.75}/>Catat</button></div>)
}
export function Transactions(){
 const h=useContext(Hide),accs:any[]=useLiveQuery(()=>db.accounts.filter(a=>!a.archived).toArray(),[])??[]
 const txs:any[]=useLiveQuery(()=>db.tx.orderBy('date').reverse().filter(t=>!t.deleted).limit(500).toArray(),[])??[]
 const rec:any[]=useLiveQuery(()=>db.recurring.filter(r=>r.active).toArray(),[])??[]
 const [f,setF]=useState({kind:'expense',acc:'',cat:'',amt:'',date:today(),note:'',q:'',rep:'',filterKind:'all',filterMonth:'',filterAccount:'all'})
 const [err,setErr]=useState(''),[saving,setSaving]=useState(false),[editing,setEditing]=useState('')
 const set=(k:string,v:string)=>setF(p=>({...p,[k]:v}))
 const kind=f.kind as 'income'|'expense'
 const account=accs.find(x=>x.id===f.acc)||accs[0]
 const parsed=account?parseMinor(f.amt,account.currency):null
 const reset=()=>{setEditing('');setF(p=>({...p,amt:'',note:'',rep:'',cat:'',date:today()}));setErr('')}
 const save=async()=>{
  if(!account)return setErr('Tambahkan rekening/dompet terlebih dahulu di menu Dompet.')
  if(!f.date)return setErr('Tanggal transaksi wajib dipilih.')
  const m=parseMinor(f.amt,account.currency);if(m===null||m<=0)return setErr('Nominal harus lebih dari 0 dan menggunakan format angka yang benar.')
  setSaving(true);setErr('')
  try{
   const t:Tx={id:editing||uid(),kind,accountId:account.id,categoryId:f.cat||CATS[kind][0],amountMinor:m,currency:account.currency,date:f.date,note:f.note.trim(),hash:'',createdAt:editing?(txs.find(x=>x.id===editing)?.createdAt??Date.now()):Date.now(),updatedAt:Date.now()};t.hash=txHash(t)
   const duplicate=await db.tx.where('hash').equals(t.hash).filter(x=>!x.deleted&&x.id!==editing).count()
   if(duplicate&&!confirm('Transaksi serupa sudah ada. Tetap simpan?'))return
   if(editing){await db.tx.update(editing,{...t,id:editing});await logAudit('transaction.update',kind,editing)}
   else {await db.tx.add(t);await logAudit('transaction.create',kind,t.id)
    if(f.rep)await db.recurring.add({id:uid(),template:{kind,accountId:account.id,categoryId:t.categoryId,amountMinor:m,currency:account.currency,note:f.note.trim()},every:'month',next:addMonth(f.date),anchorDay:Number(f.date.slice(8,10)),active:true} as any)}
   reset();setErr(editing?'Perubahan transaksi disimpan.':kind==='income'?'Pemasukan berhasil dicatat.':'Pengeluaran berhasil dicatat.')
   if(kind==='expense'){const b=await db.budgets.filter(x=>x.categoryId===t.categoryId&&x.currency===t.currency).first();if(b){const used=budgetUsed(b,await db.tx.filter(x=>!x.deleted).toArray());if(used>b.limitMinor)setErr('Tersimpan. Peringatan: anggaran kategori ini terlampaui.');else if(pct(used,b.limitMinor)>=80)setErr('Tersimpan. Peringatan: anggaran kategori hampir habis.')}}
  }catch{setErr('Gagal menyimpan transaksi. Periksa penyimpanan perangkat lalu coba lagi.')}finally{setSaving(false)}
 }
 const edit=(t:any)=>{setEditing(t.id);setF(p=>({...p,kind:t.kind==='income'?'income':'expense',acc:t.accountId,cat:t.categoryId||'',amt:(t.amountMinor/10**CURRENCIES[t.currency as CurrencyCode].d).toFixed(CURRENCIES[t.currency as CurrencyCode].d),date:t.date,note:t.note||'',rep:''}));setErr('');window.scrollTo({top:0,behavior:'smooth'})}
 const list=txs.filter(t=>(!f.q||`${t.categoryId} ${t.note} ${t.currency}`.toLowerCase().includes(f.q.toLowerCase()))&&(f.filterKind==='all'||t.kind===f.filterKind)&&(!f.filterMonth||t.date.startsWith(f.filterMonth))&&(f.filterAccount==='all'||t.accountId===f.filterAccount))
 if(!accs.length)return <div className="max-w-xl"><Box t="Mulai mencatat keuangan"><p className="text-sm text-mute">Buat rekening/dompet terlebih dahulu agar Taten tahu uang masuk atau keluar dari mana.</p><button className="btn btn-primary mt-3" onClick={()=>location.hash='wallets'}>Buka Dompet</button></Box></div>
 return <div className="max-w-2xl"><Box t={editing?'Ubah transaksi':'Catat uang masuk atau keluar'}><p className="mb-3 text-xs text-mute">Uang masuk menambah saldo rekening. Uang keluar mengurangi saldo rekening. Untuk memindahkan uang antar rekening, gunakan Transfer di menu Dompet.</p>
  <div className="transaction-kind" role="group" aria-label="Jenis transaksi"><button type="button" aria-pressed={kind==='income'} className={kind==='income'?'selected income':''} onClick={()=>{setF(p=>({...p,kind:'income',cat:''}));setErr('')}}>↓ Uang masuk <small>Gaji, bonus, penjualan, dan lainnya</small></button><button type="button" aria-pressed={kind==='expense'} className={kind==='expense'?'selected expense':''} onClick={()=>{setF(p=>({...p,kind:'expense',cat:''}));setErr('')}}>↑ Uang keluar <small>Belanja, tagihan, dan lainnya</small></button></div>
  <div className="form-grid"><label>1. Rekening<select className={inp} value={f.acc||accs[0].id} onChange={e=>set('acc',e.target.value)}>{accs.map(a=><option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select><small className="field-help">Pilih tempat uang diterima atau rekening yang dipakai membayar.</small></label>
   <label>2. Kategori<select className={inp} value={f.cat||CATS[kind][0]} onChange={e=>set('cat',e.target.value)}>{CATS[kind].map(c=><option key={c}>{c}</option>)}</select></label>
   <label>3. Nominal ({account?.currency??'IDR'})<input className={inp} inputMode="decimal" placeholder="Contoh: 150000" value={f.amt} onChange={e=>set('amt',e.target.value)}/><small className="field-help">Contoh 150000 akan dicatat sebagai Rp150.000.</small></label>
   <label>4. Tanggal<input className={inp} type="date" value={f.date} onChange={e=>set('date',e.target.value)}/></label>
   <label className="span-two">5. Catatan (opsional)<input className={inp} placeholder="Contoh: makan siang bersama keluarga" value={f.note} onChange={e=>set('note',e.target.value)}/></label>
  </div>
  {f.amt&&<div className="transaction-preview"><span>Nominal yang akan dicatat</span><strong>{parsed!==null&&parsed>0?formatMoney(parsed,account.currency):'Periksa format nominal'}</strong></div>}
  {!editing&&<label className="recurring-check"><input type="checkbox" checked={f.rep==='1'} onChange={e=>set('rep',e.target.checked?'1':'')}/> Jadikan transaksi berulang setiap bulan</label>}
  <div className="mt-4 flex flex-wrap gap-2"><button className="btn btn-primary" disabled={saving} onClick={save}><Plus size={18}/>{saving?'Menyimpan…':editing?'Simpan perubahan':`Simpan ${kind==='income'?'pemasukan':'pengeluaran'}`}</button>{editing&&<button className="btn btn-ghost" onClick={reset}>Batal ubah</button>}</div>{err&&<p className="mt-2 text-sm" role="status">{err}</p>}
 </Box>
 {rec.length>0&&<Box t="Transaksi berulang aktif">{rec.map(r=><div key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span className="num">{r.template.categoryId} · {formatMoney(r.template.amountMinor,r.template.currency,{hidden:h})} · berikutnya {r.next}</span><button className="text-neg" onClick={async()=>{await db.recurring.update(r.id,{active:false});await logAudit('recurring.stop','recurring',r.id)}}>Hentikan</button></div>)}</Box>}
 <Box t="Riwayat transaksi"><div className="form-grid"><label>Cari<input className={inp} placeholder="Kategori atau catatan" value={f.q} onChange={e=>set('q',e.target.value)}/></label><label>Jenis<select className={inp} value={f.filterKind} onChange={e=>set('filterKind',e.target.value)}><option value="all">Semua</option><option value="income">Uang masuk</option><option value="expense">Uang keluar</option><option value="transfer">Transfer</option></select></label><label>Bulan<input className={inp} type="month" value={f.filterMonth} onChange={e=>set('filterMonth',e.target.value)}/></label><label>Rekening<select className={inp} value={f.filterAccount} onChange={e=>set('filterAccount',e.target.value)}><option value="all">Semua rekening</option>{accs.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label></div>
 {list.length===0?<p className="text-sm text-mute">Belum ada transaksi yang cocok dengan pencarian/filter.</p>:list.map(t=><div key={t.id} className="card mb-2 flex items-center justify-between gap-2 p-3 text-sm"><div className="min-w-0"><div className="font-medium">{t.categoryId||'Transfer'}</div><div className="truncate text-mute">{t.date}{t.note?` · ${t.note}`:''}</div></div><div className="flex shrink-0 items-center gap-3"><span className="num" style={{color:t.kind==='income'?'var(--pos)':t.kind==='expense'?'var(--neg)':undefined}}>{formatMoney(t.kind==='income'?t.amountMinor:-t.amountMinor,t.currency,{hidden:h})}</span>{t.kind!=='transfer'&&<button aria-label="Ubah transaksi" title="Ubah" onClick={()=>edit(t)}><Pencil size={17}/></button>}<button aria-label="Hapus transaksi" title="Hapus" onClick={async()=>{if(confirm('Hapus transaksi ini? Saldo rekening akan dihitung ulang.')){await db.tx.update(t.id,{deleted:true,updatedAt:Date.now()});await logAudit('transaction.delete','tx',t.id);if(editing===t.id)reset()}}}><Trash2 size={18}/></button></div></div>)}</Box></div>
}

export function Wallets(){
  const {base,rates}=useBase(),accs:any[]=useLiveQuery(()=>db.accounts.filter(a=>!a.archived).toArray(),[])??[]
  const [t,setT]=useState({from:'',to:'',amt:'',toAmt:'',date:today()}),[m,setM]=useState({c:'USD',r:''}),[msg,setMsg]=useState('')
  const last=Math.max(0,...rates.map(r=>r.at))
  const A=accs.find(x=>x.id===(t.from||accs[0]?.id)),B=accs.find(x=>x.id===(t.to||accs[1]?.id))
  const cross=!!A&&!!B&&A.id!==B.id&&A.currency!==B.currency,autoRate=cross?findRate(rates,A.currency,B.currency):null
  const preview=(()=>{if(!cross||autoRate===null)return null;const v=parseMinor(t.amt,A.currency);if(!v||v<=0)return null;try{return convertMinor(v,A.currency,B.currency,autoRate)}catch{return null}})()
  const refresh=async()=>{try{const r=await refreshRates(base);setMsg(`Kurs diperbarui${r.keptManual?` (${r.keptManual} kurs manual dipertahankan)`:''}.`)}catch{setMsg('Gagal memperbarui kurs. Memakai kurs tersimpan terakhir.')}}
  const manual=async()=>{const r=Number(m.r.replace(',','.'));if(!Number.isFinite(r)||!(r>0))return setMsg('Kurs tidak valid.');await db.rates.put({id:`${base}-${m.c}`,base,quote:m.c as CurrencyCode,rate:r,at:Date.now(),manual:true});setMsg('Kurs manual disimpan.')}
  const countTx=async(id:string)=>(await db.tx.where('accountId').equals(id).filter(x=>!x.deleted).count())+(await db.tx.where('toAccountId').equals(id).filter(x=>!x.deleted).count())
  const transfer=async()=>{
    if(!A||!B||A.id===B.id)return setMsg('Pilih dua rekening berbeda.')
    const v=parseMinor(t.amt,A.currency);if(!v||v<=0)return setMsg('Jumlah tidak valid.')
    if(!/^\d{4}-\d{2}-\d{2}$/.test(t.date))return setMsg('Tanggal tidak valid.')
    const x:Tx={id:uid(),kind:'transfer',accountId:A.id,toAccountId:B.id,categoryId:'Transfer',amountMinor:v,currency:A.currency,date:t.date,hash:'',createdAt:Date.now(),updatedAt:Date.now()}
    if(cross){
      const to=t.toAmt.trim()?parseMinor(t.toAmt,B.currency):preview
      if(to===null||to<=0)return setMsg('Isi jumlah yang diterima rekening tujuan (kurs belum tersedia atau nominal tidak valid).')
      x.toAmountMinor=to;x.toCurrency=B.currency;x.exchangeRate=(to/10**CURRENCIES[B.currency as CurrencyCode].d)/(v/10**CURRENCIES[A.currency as CurrencyCode].d)}
    x.hash=txHash(x)
    await db.tx.add(x);await logAudit('transfer.create','tx',x.id);setT({...t,amt:'',toAmt:''});setMsg('Transfer dicatat.')}
  return (<div className="max-w-xl"><Crud title="Rekening & dompet" table={db.accounts} init={{archived:false}} extra={r=><Bal a={r}/>}
    guardSave={async(orig,next)=>orig&&next.currency!==orig.currency&&await countTx(orig.id)>0?'Mata uang rekening tidak dapat diubah karena sudah memiliki transaksi.':null}
    guardDelete={async r=>{const n=await countTx(r.id);if(!n)return false
      if(confirm(`Rekening ini memiliki ${n} transaksi. Arsipkan saja? Riwayat tetap tersimpan, tetapi rekening disembunyikan dan tidak dihitung di total saldo.`)){await db.accounts.update(r.id,{archived:true});await logAudit('account.archive','accounts',r.id)}
      return true}}
    fields={[{k:'name',l:'Nama',t:'text'},{k:'type',l:'Jenis',t:'select',o:['bank','cash','ewallet','savings','business','debit','credit']},{k:'openingMinor',l:'Saldo awal',t:'money'}]}/>
    {accs.length>1&&<Box t="Transfer antar rekening"><div className="grid gap-2 sm:grid-cols-3">
      <select className={inp} aria-label="Dari rekening" value={t.from||accs[0].id} onChange={e=>setT({...t,from:e.target.value})}>{accs.map(a=><option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select>
      <select className={inp} aria-label="Ke rekening" value={t.to||accs[1].id} onChange={e=>setT({...t,to:e.target.value})}>{accs.map(a=><option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select>
      <input className={inp} inputMode="decimal" aria-label="Jumlah dikirim" placeholder={`Jumlah${A?` (${A.currency})`:''}`} value={t.amt} onChange={e=>setT({...t,amt:e.target.value})}/>
      {cross&&<input className={inp} inputMode="decimal" aria-label="Jumlah diterima" placeholder={`Diterima (${B.currency})`} value={t.toAmt} onChange={e=>setT({...t,toAmt:e.target.value})}/>}
      <input className={inp} type="date" aria-label="Tanggal transfer" value={t.date} onChange={e=>setT({...t,date:e.target.value})}/></div>
      {cross&&<p className="mt-2 text-xs text-mute">{preview!==null?`Perkiraan diterima dengan kurs tersimpan: ${formatMoney(preview,B.currency)}. Kosongkan kolom "Diterima" untuk memakainya, atau isi sesuai nominal sebenarnya.`:`Beda mata uang: isi jumlah yang benar-benar diterima ${B.currency}.`}</p>}
      <button className="btn btn-primary mt-3" onClick={transfer}>Transfer</button></Box>}
    <Box t={`Kurs terhadap ${base}`}><button className="btn btn-ghost" onClick={refresh}><RefreshCw size={18} strokeWidth={1.75}/>Perbarui kurs</button>
      <p className="mt-2 text-xs text-mute">{last?`Terakhir diperbarui ${new Date(last).toLocaleString('id-ID')}`:'Belum ada kurs tersimpan.'}</p>
      <div className="mt-3 flex gap-2"><Sel v={m.c} set={c=>setM({...m,c})} o={CC.filter(c=>c!==base)}/><input className={inp} inputMode="decimal" aria-label="Kurs manual" placeholder={`${m.c} per 1 ${base}`} value={m.r} onChange={e=>setM({...m,r:e.target.value})}/><button className="btn btn-ghost" onClick={manual}>Simpan</button></div>
      {rates.map(r=><div key={r.id} className="num flex items-center justify-between gap-2 py-1 text-sm"><span>1 {r.base}</span><span>{r.rate} {r.quote}{r.manual?' (manual)':''}{r.manual&&<button className="ml-3 text-neg" aria-label={`Hapus kurs manual ${r.base}-${r.quote}`} onClick={async()=>{await db.rates.delete(r.id);await logAudit('rate.delete','rates',r.id)}}>Hapus</button>}</span></div>)}
      {msg&&<p className="mt-2 text-sm text-mute" role="status">{msg}</p>}</Box></div>)
}
export function Planning(){return (<div className="max-w-xl">
  <Crud title="Anggaran" table={db.budgets} fields={[{k:'categoryId',l:'Kategori',t:'select',o:CATS.expense},{k:'period',l:'Periode',t:'select',o:['month','week','day','year']},{k:'limitMinor',l:'Batas',t:'money'},{k:'start',l:'Mulai',t:'date'}]}/>
  <Crud title="Tabungan & target" table={db.goals} fields={[{k:'name',l:'Nama target',t:'text'},{k:'kind',l:'Jenis',t:'select',o:['Dana darurat','Pendidikan','Rumah','Kendaraan','Liburan','Barang','Khusus']},{k:'targetMinor',l:'Target',t:'money'},{k:'savedMinor',l:'Terkumpul',t:'money'},{k:'deadline',l:'Tenggat',t:'date'}]}
    extra={r=><div className="num text-mute">{pct(r.savedMinor,r.targetMinor,[0,100])}% tercapai</div>}/>
  <Crud title="Tagihan" table={db.bills} fields={[{k:'name',l:'Nama tagihan',t:'text'},{k:'amountMinor',l:'Jumlah',t:'money'},{k:'dueDate',l:'Jatuh tempo',t:'date'},{k:'status',l:'Status',t:'select',o:['unpaid','paid','late']}]}/>
  <Crud title="Utang & piutang" table={db.debts} fields={[{k:'party',l:'Pihak terkait',t:'text'},{k:'direction',l:'Jenis',t:'select',o:['owe','owed']},{k:'principalMinor',l:'Jumlah pinjaman',t:'money'},{k:'paidMinor',l:'Sudah dibayar',t:'money'},{k:'date',l:'Tanggal',t:'date'},{k:'due',l:'Jatuh tempo',t:'date'}]}/></div>)}
export function Assets(){return (<div className="max-w-xl">
  <Crud title="Aset" table={db.assets} init={{history:[]}} fields={[{k:'name',l:'Nama aset',t:'text'},{k:'kind',l:'Jenis',t:'select',o:['Rumah','Tanah','Properti','Kendaraan','Emas','Deposito','Investasi','Barang berharga']},{k:'valueMinor',l:'Nilai',t:'money'}]}/>
  <Crud title="Investasi (pencatatan)" table={db.investments} init={{lots:[]}} fields={[{k:'name',l:'Nama',t:'text'},{k:'kind',l:'Jenis',t:'select',o:['Saham','Reksa dana','Obligasi','Emas','Deposito','Lainnya']},{k:'costMinor',l:'Modal awal',t:'money'},{k:'valueMinor',l:'Nilai saat ini',t:'money'}]}
    extra={r=><div className="num text-mute">Untung/rugi {formatMoney(r.valueMinor-r.costMinor,r.currency,{sign:true})} ({pct(r.valueMinor-r.costMinor,r.costMinor)}%)</div>}/></div>)}
export function CalendarPage(){
  const ym=ago(0),tx:any[]=useLiveQuery(()=>db.tx.filter(t=>!t.deleted).toArray(),[])??[],bills:any[]=useLiveQuery(()=>db.bills.toArray(),[])??[]
  const ev:Record<string,string[]>={}
  tx.filter(t=>t.date.startsWith(ym)).forEach(t=>(ev[t.date]??=[]).push(`${t.kind==='income'?'Masuk':t.kind==='expense'?'Keluar':'Transfer'}: ${t.categoryId} ${formatMoney(t.amountMinor,t.currency)}`))
  bills.filter(b=>b.dueDate.startsWith(ym)).forEach(b=>(ev[b.dueDate]??=[]).push(`Tagihan: ${b.name} (${b.status})`))
  const days=Object.keys(ev).sort()
  return (<div className="max-w-xl"><p className="mb-3 text-sm text-mute">Bulan {ym}</p>{days.length===0&&<p className="text-sm text-mute">Belum ada kegiatan bulan ini.</p>}
    {days.map(d=><div key={d} className="card mb-2 p-3 text-sm"><div className="num font-medium">{d}</div>{ev[d]!.map((e,i)=><div key={i} className="text-mute">{e}</div>)}</div>)}</div>)
}
export function Analytics(){
  const {base,toBase,hasRate}=useBase(),fm=(m:number)=>formatMoney(m,base)
  const tx:any[]=useLiveQuery(()=>db.tx.filter(t=>!t.deleted&&t.kind!=='transfer').toArray(),[])??[]
  const debts:any[]=useLiveQuery(()=>db.debts.toArray(),[])??[],assets:any[]=useLiveQuery(()=>db.assets.toArray(),[])??[]
  const by=(m:string,k:string)=>{const o:Record<string,number>={};tx.filter(t=>t.kind===k&&t.date.startsWith(m)).forEach(t=>{o[t.categoryId]=(o[t.categoryId]??0)+toBase(t.amountMinor,t.currency)});return o}
  const missingRates=[...new Set(tx.map(t=>t.currency).filter(c=>c!==base&&!hasRate(c)))],ec=by(ago(0),'expense'),pc=by(ago(1),'expense'),inc=sum(Object.values(by(ago(0),'income'))),exp=sum(Object.values(ec))
  const top=Object.entries(ec).sort((a,b)=>b[1]-a[1])[0],up=Object.entries(ec).filter(([k])=>pc[k]).map(([k,v])=>[k,pct(v-pc[k]!,pc[k]!)] as [string,number]).sort((a,b)=>b[1]-a[1])[0]
  const avg3=sum([1,2,3].map(i=>sum(Object.values(by(ago(i),'expense')))))/3
  const ins:string[]=[]
  if(top) ins.push(`Pengeluaran terbesar bulan ini: ${top[0]} (${fm(top[1])}).`)
  if(up&&up[1]>0) ins.push(`Pengeluaran ${up[0]} naik ${up[1]}% dari bulan lalu.`)
  if(exp) ins.push(`Rata-rata pengeluaran per hari: ${fm(Math.round(exp/new Date().getDate()))}.`)
  if(avg3>0) ins.push(`Perkiraan pengeluaran bulan depan: ${fm(Math.round(avg3))}.`)
  if(inc||exp) ins.push(`Arus kas bulan ini: ${formatMoney(inc-exp,base,{sign:true})}.`)
  const debt=sum(debts.filter(x=>x.direction==='owe').map(x=>toBase(x.principalMinor-x.paidMinor,x.currency))),aset=sum(assets.map(a=>toBase(a.valueMinor,a.currency)))
  const rate=pct(inc-exp,inc),score=Math.min(100,Math.max(0,Math.round(50+rate*0.8-Math.min(30,(aset?debt/aset:debt?1:0)*30))))
  const goals:any[]=useLiveQuery(()=>db.goals.toArray(),[])??[],ef=goals.filter(g=>g.kind==='Dana darurat'),efTot=sum(ef.map(g=>toBase(g.savedMinor,g.currency)))
  const dayTot:Record<string,number>={};tx.filter(t=>t.kind==='expense').forEach(t=>{dayTot[t.date]=(dayTot[t.date]??0)+toBase(t.amountMinor,t.currency)})
  const cells=Array.from({length:84},(_,i)=>{const x=new Date();x.setDate(x.getDate()-(83-i));const k=x.toLocaleDateString('sv-SE');return {k,v:dayTot[k]??0}}),mx=Math.max(1,...cells.map(c=>c.v))
  let streak=0;for(let i=0;i<365;i++){const x=new Date();x.setDate(x.getDate()-i);if(dayTot[x.toLocaleDateString('sv-SE')])break;streak++}
  return (<div className="max-w-xl">{missingRates.length>0&&<p className="mb-3 rounded-ctl border border-hair bg-canvas p-3 text-xs text-mute">Analitik belum mengonversi transaksi {missingRates.join(', ')} karena kurs belum tersedia.</p>}<Box t="Skor kesehatan keuangan">{inc||exp?<><div className="num text-3xl font-semibold">{score}<span className="text-base text-mute"> / 100</span></div>
    <p className="mt-1 text-sm text-mute">Perkiraan dari rasio tabungan bulan ini ({rate}%) dan rasio utang terhadap aset.</p></>:<p className="text-sm text-mute">Belum ada transaksi bulan ini.</p>}</Box>
    <Box t="Smart Insights (offline)">{ins.length?ins.map((s,i)=><p key={i} className="py-1 text-sm">{s}</p>):<p className="text-sm text-mute">Insight muncul setelah ada transaksi.</p>}</Box>
    <Box t="Dana darurat">{ef.length?<p className="text-sm">{avg3>0?`Dana darurat setara ${Math.round(efTot/avg3*10)/10} bulan pengeluaran (ideal 3–6 bulan).`:'Belum cukup data pengeluaran untuk menghitung.'}</p>:<p className="text-sm text-mute">Buat target "Dana darurat" di Perencanaan.</p>}</Box>
    <Box t="No-Spend Challenge">{tx.length?<p className="num text-sm">{streak} hari berturut-turut tanpa pengeluaran{streak>=365?'+':''}.</p>:<p className="text-sm text-mute">Mulai dengan mencatat transaksi.</p>}</Box>
    <Box t="Spending Heatmap, 12 minggu"><div style={{display:'grid',gridAutoFlow:'column',gridTemplateRows:'repeat(7,1fr)',gap:4}}>{cells.map(c=><div key={c.k} title={`${c.k}: ${fm(c.v)}`} className="h-4 rounded-sm" style={{background:c.v?'var(--accent)':'var(--hair)',opacity:c.v?0.25+0.75*c.v/mx:1}}/>)}</div></Box></div>)
}
const dl=(name:string,blob:Blob)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
export function Reports(){
  const [m,setM]=useState(ago(0)),tx:any[]=useLiveQuery(()=>db.tx.filter(t=>!t.deleted&&t.date.startsWith(m)).toArray(),[m])??[]
  const totals:Record<string,{in:number;out:number}>={};tx.forEach(t=>{if(t.kind==='transfer')return;const o=totals[t.currency]??={in:0,out:0};if(t.kind==='income')o.in+=t.amountMinor;else o.out+=t.amountMinor})
  const rows=tx.map(t=>({Tanggal:t.date,Jenis:t.kind,Kategori:t.categoryId,Jumlah:t.amountMinor/10**CURRENCIES[t.currency as CurrencyCode].d,'Mata uang':t.currency,Catatan:t.note??''}))
  const csvCell=(v:unknown)=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return `"${s.replace(/"/g,'""')}"`}
  const csv=()=>dl(`taten-${m}.csv`,new Blob(['\ufeffTanggal,Jenis,Kategori,Jumlah,Mata uang,Catatan\n'+rows.map(r=>Object.values(r).map(csvCell).join(',')).join('\n')],{type:'text/csv;charset=utf-8'}))
  const xlsx=async()=>{const X=await import('xlsx'),wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.json_to_sheet(rows),'Transaksi');X.writeFile(wb,`taten-${m}.xlsx`)}
  return (<div className="max-w-xl"><Box t="Laporan bulanan"><div className="mb-3"><TatenLogo size={36} variant="full" tagline/></div>
    <input className={inp} type="month" value={m} onChange={e=>setM(e.target.value)}/><p className="mt-2 text-sm text-mute">{tx.length} transaksi pada periode ini.</p>{Object.entries(totals).map(([c,o])=><div key={c} className="num mt-2 rounded-ctl bg-canvas p-3 text-sm"><div className="flex justify-between"><span className="text-mute">Masuk {c}</span><span>{formatMoney(o.in,c as CurrencyCode)}</span></div><div className="flex justify-between"><span className="text-mute">Keluar {c}</span><span>{formatMoney(o.out,c as CurrencyCode)}</span></div><div className="flex justify-between font-semibold"><span>Selisih {c}</span><span>{formatMoney(o.in-o.out,c as CurrencyCode,{sign:true})}</span></div></div>)}
    <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-primary" onClick={csv}><Download size={18} strokeWidth={1.75}/>CSV</button><button className="btn btn-primary" onClick={xlsx}><Download size={18} strokeWidth={1.75}/>Excel</button><button className="btn btn-ghost" onClick={()=>print()}>Cetak / PDF</button></div></Box></div>)
}
// Seluruh data pengguna yang perlu ikut backup; metadata backup sendiri tetap lokal.
const TABLES=['accounts','tx','recurring','budgets','goals','bills','debts','assets','investments','rates','categories','settings','audit','subscriptions','notes','challenges','milestones','emergencyFunds','forecastEvents'] as const
// Tabel yang baru ada di versi lebih baru: cadangan lama tanpa tabel ini tetap sah.
const OPTIONAL_TABLES=new Set<string>(['subscriptions','notes','challenges','milestones','emergencyFunds','forecastEvents'])
// Kunci kredensial perangkat tidak ikut dipulihkan (biometrik terikat ke perangkat asal).
const DEVICE_SETTINGS=new Set(['bio'])
const BACKUP_FORMAT='taten-backup-v2'
async function aesKey(p:string,s:Uint8Array){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:s as BufferSource,iterations:210000},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
export function Backup(){
  const [pw,setPw]=useState(''),[msg,setMsg]=useState(''),[issues,setIssues]=useState<string[]|null>(null)
  const exp=async()=>{if(pw.length<6)return setMsg('Password minimal 6 karakter.')
    const data:any={format:BACKUP_FORMAT,createdAt:Date.now(),data:{}}
    for(const t of TABLES)data.data[t]=await (db as any)[t].toArray()
    data.data.tx=data.data.tx.map(({receipt:_r,...x}:any)=>x) // Blob tidak dapat diserialisasi ke JSON
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
    const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await aesKey(pw,salt),new TextEncoder().encode(JSON.stringify(data)))
    dl(`taten-${today()}.taten`,new Blob([salt,iv,ct]));await db.backups.add({id:uid(),at:Date.now(),target:'local',ok:true,bytes:ct.byteLength})
    await db.audit.add({at:Date.now(),action:'backup.export',entity:'backup'})
    setMsg('Cadangan terenkripsi (AES-256-GCM) diunduh.')}
  const imp=async(f?:File)=>{if(!f)return;if(!pw)return setMsg('Isi password cadangan dulu.')
    let data:any
    try{const b=new Uint8Array(await f.arrayBuffer());data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(16,28)},await aesKey(pw,b.slice(0,16)),b.slice(28))))}
    catch{return setMsg('Password salah atau file cadangan rusak. Data Anda tidak diubah.')}
    if(data?.format!==BACKUP_FORMAT||!data.data||!TABLES.filter(t=>!OPTIONAL_TABLES.has(t)).every(t=>Array.isArray(data.data[t])))
      return setMsg('Format cadangan tidak lengkap atau tidak didukung. Data tidak diubah.')
    for(const t of TABLES)if(!Array.isArray(data.data[t]))data.data[t]=[]
    data.data.settings=data.data.settings.filter((x:any)=>!DEVICE_SETTINGS.has(x?.key))
    if(!confirm('Semua data pengguna saat ini akan diganti dengan isi cadangan. Lanjutkan?'))return
    try{
      const keepBio=await db.settings.get('bio')
      await db.transaction('rw',...TABLES.map(t=>(db as any)[t]),async()=>{
        for(const t of TABLES){await (db as any)[t].clear();if(data.data[t].length)await (db as any)[t].bulkAdd(data.data[t])}
        if(keepBio)await db.settings.put(keepBio)
      })
      await db.audit.add({at:Date.now(),action:'backup.restore',entity:'backup'})
      const issues=await integrityCheck();setIssues(issues)
      setMsg(issues.length?`Data dipulihkan, tetapi ${issues.length} temuan perlu ditinjau (lihat Cek integritas).`:'Data berhasil dipulihkan.')
    }catch{setMsg('Pemulihan gagal karena data dalam cadangan tidak konsisten. Data Anda tidak diubah.')}}
  const last=useLiveQuery(()=>db.backups.orderBy('at').last(),[])
  return (<div className="max-w-xl"><Box t="Cadangan lokal"><div className="mb-3"><TatenLogo size={36} variant="full"/></div>
    <p className="mb-3 text-sm text-mute">{last?`Cadangan terakhir: ${new Date(last.at).toLocaleString('id-ID')}`:'Belum pernah mencadangkan data.'}</p>
    <input className={inp} type="password" placeholder="Password cadangan" value={pw} onChange={e=>setPw(e.target.value)}/>
    <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-primary" onClick={exp}><Download size={18} strokeWidth={1.75}/>Cadangkan</button>
      <label className="btn btn-ghost cursor-pointer">Pulihkan<input type="file" accept=".taten" hidden onChange={e=>{void imp(e.target.files?.[0]);e.target.value=''}}/></label></div>
    {msg&&<p className="mt-3 text-sm" role="status">{msg}</p>}</Box>
    <Box t="Cek integritas data"><button className="btn btn-ghost" onClick={async()=>setIssues(await integrityCheck())}>Periksa data</button>
      {issues&&(issues.length?issues.map((s,i)=><Err key={i} m={s}/>):<p className="mt-2 text-sm text-pos">Tidak ada masalah ditemukan.</p>)}</Box></div>)
}
