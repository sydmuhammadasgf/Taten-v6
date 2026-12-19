import {useState,type ReactNode} from 'react'
import {useLiveQuery} from 'dexie-react-hooks'
import {db} from './db'
import {CURRENCIES,type CurrencyCode,installment,findRate} from './money'

const input='h-11 w-full rounded-ctl border border-hair bg-canvas px-3 text-base'
const n=(v:string)=>{const x=Number(v.replace(',','.'));return Number.isFinite(x)?x:0}
const fmt=(v:number)=>new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(Number.isFinite(v)?v:0)
function Field({label,value,onChange,placeholder='0',type='number'}:{label:string;value:string;onChange:(v:string)=>void;placeholder?:string;type?:string}){
 return <label className="block text-xs text-mute">{label}<input className={input+' mt-1'} type={type} inputMode={type==='number'?'decimal':undefined} value={value} placeholder={placeholder} onChange={e=>onChange(e.target.value)}/></label>
}
function Card({title,children}:{title:string;children:ReactNode}){return <section className="card p-4"><h2 className="mb-3 text-sm font-semibold">{title}</h2>{children}</section>}
function Result({label,value}:{label:string;value:string}){return <div className="mt-3 rounded-ctl bg-canvas p-3"><div className="text-xs text-mute">{label}</div><div className="num mt-1 text-lg font-semibold">{value}</div></div>}
export function QuickTools(){
 const [v,setV]=useState<Record<string,string>>({})
 const put=(k:string,x:string)=>setV(p=>({...p,[k]:x}))
 const rates=useLiveQuery(()=>db.rates.toArray(),[])??[]
 const [from,setFrom]=useState<CurrencyCode>('USD'),[to,setTo]=useState<CurrencyCode>('IDR')
 const fx=findRate(rates,from,to),amount=n(v.fx)
 const converted=fx===null?null:amount*fx
 const money=(x:number)=>fmt(x)
 const p=n(v.principal),annual=n(v.interest),months=Math.max(0,Math.floor(n(v.months)))
 const p2=n(v.principal2),a2=n(v.interest2),m2=Math.max(0,Math.floor(n(v.months2))),monthly=m2&&p2>=0&&a2>=0?installment(Math.round(p2*100),a2,m2)/100:0
 const savingsStart=n(v.start),monthlySave=n(v.monthly),target=n(v.target),saveMonths=monthlySave>0?Math.max(0,Math.ceil((target-savingsStart)/monthlySave)):0
 const interestTotal=p*Math.pow(1+annual/1200,months)-p
 const budget=n(v.limit),spent=n(v.spent)
 const net=n(v.assets)-n(v.liabilities)
 const people=Math.max(1,Math.floor(n(v.people))),bill=n(v.bill),tip=n(v.tip)
 const share=(bill*(1+tip/100))/people
 const pctBase=n(v.base),pctValue=n(v.percent)
 const pctResult=pctBase*pctValue/100
 const financialTotal=n(v.fa)+n(v.fb)-n(v.fc)
 return <div className="max-w-3xl space-y-3">
  <p className="text-sm text-mute">Sembilan alat bantu hitung. Perhitungan dilakukan di perangkat dan dapat digunakan tanpa internet. Hasil adalah estimasi, bukan nasihat keuangan.</p>
  <div className="grid gap-3 sm:grid-cols-2">
   <Card title="1. Kalkulator keuangan"><div className="grid grid-cols-2 gap-2"><Field label="Pemasukan" value={v.fa??''} onChange={x=>put('fa',x)}/><Field label="Pemasukan tambahan" value={v.fb??''} onChange={x=>put('fb',x)}/><Field label="Pengeluaran" value={v.fc??''} onChange={x=>put('fc',x)}/></div><Result label="Sisa arus kas" value={money(financialTotal)}/></Card>
   <Card title="2. Kalkulator persentase"><div className="grid grid-cols-2 gap-2"><Field label="Nilai dasar" value={v.base??''} onChange={x=>put('base',x)}/><Field label="Persentase (%)" value={v.percent??''} onChange={x=>put('percent',x)}/></div><Result label={`${fmt(pctValue)}% dari ${money(pctBase)}`} value={money(pctResult)}/></Card>
   <Card title="3. Kalkulator tabungan"><div className="grid grid-cols-2 gap-2"><Field label="Saldo awal" value={v.start??''} onChange={x=>put('start',x)}/><Field label="Target" value={v.target??''} onChange={x=>put('target',x)}/><Field label="Setoran per bulan" value={v.monthly??''} onChange={x=>put('monthly',x)}/></div><Result label="Perkiraan waktu mencapai target" value={target<=savingsStart?'Target tercapai':monthlySave>0?`${saveMonths} bulan`:'Masukkan setoran bulanan'}/><p className="mt-2 text-xs text-mute">Belum memperhitungkan bunga atau imbal hasil.</p></Card>
   <Card title="4. Kalkulator bunga majemuk"><div className="grid grid-cols-2 gap-2"><Field label="Pokok awal" value={v.principal??''} onChange={x=>put('principal',x)}/><Field label="Bunga per tahun (%)" value={v.interest??''} onChange={x=>put('interest',x)}/><Field label="Durasi (bulan)" value={v.months??''} onChange={x=>put('months',x)}/></div><Result label="Estimasi bunga terkumpul" value={money(interestTotal)}/><div className="mt-2 text-xs text-mute">Nilai akhir: {money(p+interestTotal)}</div></Card>
   <Card title="5. Kalkulator cicilan"><div className="grid grid-cols-2 gap-2"><Field label="Pokok pinjaman" value={v.principal2??''} onChange={x=>put('principal2',x)}/><Field label="Bunga per tahun (%)" value={v.interest2??''} onChange={x=>put('interest2',x)}/><Field label="Tenor (bulan)" value={v.months2??''} onChange={x=>put('months2',x)}/></div><Result label="Estimasi cicilan per bulan" value={money(monthly)}/><div className="mt-2 text-xs text-mute">Menggunakan simulasi angsuran anuitas.</div></Card>
   <Card title="6. Kalkulator anggaran"><div className="grid grid-cols-2 gap-2"><Field label="Batas anggaran" value={v.limit??''} onChange={x=>put('limit',x)}/><Field label="Sudah digunakan" value={v.spent??''} onChange={x=>put('spent',x)}/></div><Result label="Sisa anggaran" value={money(budget-spent)}/><div className="mt-2 text-xs text-mute">Terpakai: {budget>0?fmt(spent/budget*100):'0'}%</div></Card>
   <Card title="7. Kalkulator kekayaan bersih"><div className="grid grid-cols-2 gap-2"><Field label="Total aset" value={v.assets??''} onChange={x=>put('assets',x)}/><Field label="Total kewajiban" value={v.liabilities??''} onChange={x=>put('liabilities',x)}/></div><Result label="Kekayaan bersih" value={money(net)}/></Card>
   <Card title="8. Kalkulator konversi mata uang"><Field label="Jumlah" value={v.fx??''} onChange={x=>put('fx',x)}/><div className="mt-2 grid grid-cols-2 gap-2"><label className="text-xs text-mute">Dari<select className={input+' mt-1'} value={from} onChange={e=>setFrom(e.target.value as CurrencyCode)}>{Object.keys(CURRENCIES).map(c=><option key={c}>{c}</option>)}</select></label><label className="text-xs text-mute">Ke<select className={input+' mt-1'} value={to} onChange={e=>setTo(e.target.value as CurrencyCode)}>{Object.keys(CURRENCIES).map(c=><option key={c}>{c}</option>)}</select></label></div><Result label="Hasil konversi" value={converted===null?'Kurs belum tersedia. Perbarui kurs di Dompet.':`${money(converted)} ${to}`}/></Card>
   <Card title="9. Kalkulator pembagian pengeluaran"><div className="grid grid-cols-2 gap-2"><Field label="Total tagihan" value={v.bill??''} onChange={x=>put('bill',x)}/><Field label="Tip (%)" value={v.tip??''} onChange={x=>put('tip',x)}/><Field label="Jumlah orang" value={v.people??''} onChange={x=>put('people',x)}/></div><Result label="Bagian per orang (termasuk tip)" value={money(share)}/></Card>
  </div>
 </div>
}
