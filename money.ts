// Semua nilai uang = integer satuan terkecil (minor units). Tidak ada float yang disimpan.
export const CURRENCIES = {
  IDR:{name:'Rupiah Indonesia',d:0},SAR:{name:'Riyal Saudi',d:2},USD:{name:'Dolar Amerika',d:2},MYR:{name:'Ringgit Malaysia',d:2},
  EUR:{name:'Euro',d:2},JPY:{name:'Yen Jepang',d:0},GBP:{name:'Poundsterling',d:2},AED:{name:'Dirham UEA',d:2},
  SGD:{name:'Dolar Singapura',d:2},CNY:{name:'Yuan Tiongkok',d:2},AUD:{name:'Dolar Australia',d:2},CAD:{name:'Dolar Kanada',d:2},
  CHF:{name:'Franc Swiss',d:2},INR:{name:'Rupee India',d:2},
} as const
export type CurrencyCode = keyof typeof CURRENCIES
export type Minor = number
const dec=(c:CurrencyCode)=>CURRENCIES[c].d

/** Parse string input ("1.234,56" / "1234.56") ke minor units tanpa float. Null jika tidak valid. */
export function parseMinor(input:string,c:CurrencyCode):Minor|null{
  const d=dec(c);let s=input.trim().replace(/\s/g,'');if(!s)return null
  let sign=1;if(s.startsWith('-')||s.startsWith('+')){if(s[0]==='-')sign=-1;s=s.slice(1)}
  if(!s||!/^[0-9.,]+$/.test(s))return null
  const commas=(s.match(/,/g)||[]).length,dots=(s.match(/\./g)||[]).length
  let integer=s,fraction=''
  if(commas&&dots){
    const decimal=s.lastIndexOf(',')>s.lastIndexOf('.')?',':'.'
    const group=decimal===','?'.':','
    if((decimal===','?commas:dots)!==1)return null
    const parts=s.split(decimal);if(parts.length!==2||!parts[1]||parts[1].length>d||!/^\d+$/.test(parts[1]))return null
    if(!new RegExp(`^\\d{1,3}(?:\\${group}\\d{3})*$`).test(parts[0]))return null
    integer=parts[0].replace(/[.,]/g,'');fraction=parts[1]
  }else if(commas||dots){
    const sep=commas?',':'.',count=commas||dots,parts=s.split(sep)
    if(count===1&&d>0&&parts[1]!.length>=1&&parts[1]!.length<=d){integer=parts[0]!;fraction=parts[1]!}
    else if(parts.every(x=>/^\d+$/.test(x))&&parts[0]!.length>=1&&parts[0]!.length<=3&&parts.slice(1).every(x=>x.length===3)){integer=parts.join('')}
    else return null
  }
  if(!/^\d+$/.test(integer)||!/^\d*$/.test(fraction))return null
  const value=Number(integer)*10**d+Number((fraction+'0'.repeat(d)).slice(0,d))
  return Number.isSafeInteger(value)?sign*value:null
}
export function formatMoney(m:Minor,c:CurrencyCode,opt:{hidden?:boolean;sign?:boolean}={}):string{
  if(opt.hidden) return `${c} ••••••`
  const d=dec(c),abs=Math.abs(m),major=Math.trunc(abs/10**d),minor=abs%10**d
  const s=new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format(major)+(d?','+String(minor).padStart(d,'0'):'')
  return `${m<0?'−':opt.sign&&m>0?'+':''}${c} ${s}`
}
export const add=(...v:Minor[]):Minor=>v.reduce((a,b)=>a+b,0)
/** Persentase aman: 0 saat penyebut 0/non-finite; di-clamp opsional. */
export function pct(part:number,whole:number,clamp?:[number,number]):number{
  if(!whole||!Number.isFinite(part/whole)) return 0
  const p=Math.round((part/whole)*10000)/100; return clamp?Math.min(clamp[1],Math.max(clamp[0],p)):p
}
/** Bagi rata tanpa kehilangan sen: sisa dibagikan 1 unit ke bagian pertama. */
export function splitMinor(total:Minor,n:number):Minor[]{
  if(!Number.isSafeInteger(total))throw new RangeError('Jumlah harus berupa integer aman')
  if(!Number.isInteger(n)||n<1||n>10000) return []
  const base=Math.trunc(total/n),rem=total-base*n
  return Array.from({length:n},(_,i)=>base+(i<Math.abs(rem)?Math.sign(rem):0))
}
/** rate = unit 'to' per 1 unit 'from' (mayor). Pembulatan half-away-from-zero. */
export function convertMinor(m:Minor,from:CurrencyCode,to:CurrencyCode,rate:number):Minor{
  if(!Number.isSafeInteger(m))throw new RangeError('Jumlah harus berupa integer aman')
  if(!Number.isFinite(rate)||rate<=0) throw new RangeError('Kurs tidak valid')
  const x=m*rate*10**(dec(to)-dec(from));if(!Number.isFinite(x)||Math.abs(x)>Number.MAX_SAFE_INTEGER)throw new RangeError('Hasil konversi di luar batas aman');return Math.sign(x)*Math.round(Math.abs(x))
}
/** Cicilan anuitas (bulanan) dalam minor units; bunga 0% ditangani. */
export function installment(principal:Minor,annualPct:number,months:number):Minor{
  if(!Number.isSafeInteger(principal)||principal<0||!Number.isFinite(annualPct)||annualPct<0||!Number.isInteger(months)||months<0)throw new RangeError('Parameter cicilan tidak valid')
  if(months===0)return 0; const r=annualPct/1200
  return r===0?Math.round(principal/months):Math.round(principal*r/(1-Math.pow(1+r,-months)))
}

export interface RateLike{base:CurrencyCode;quote:CurrencyCode;rate:number;at:number;manual?:boolean}
const validRate=(r:RateLike)=>Number.isFinite(r.rate)&&r.rate>0
/** Kurs langsung atau terbalik antara dua mata uang; yang terbaru menang. */
export function directRate(rates:readonly RateLike[],from:CurrencyCode,to:CurrencyCode):{rate:number;at:number;manual:boolean}|null{
  let best:{rate:number;at:number;manual:boolean}|null=null
  for(const r of rates){if(!validRate(r))continue
    const v=r.base===from&&r.quote===to?r.rate:r.base===to&&r.quote===from?1/r.rate:0
    if(v&&(!best||r.at>best.at))best={rate:v,at:r.at,manual:!!r.manual}}
  return best
}
/** 1 `from` = berapa `to`. Memakai kurs langsung/terbalik, lalu satu mata uang perantara. null jika tidak ada. */
export function findRate(rates:readonly RateLike[],from:CurrencyCode,to:CurrencyCode):number|null{
  if(from===to)return 1
  const d=directRate(rates,from,to);if(d)return d.rate
  const pivots=new Set<CurrencyCode>();for(const r of rates){pivots.add(r.base);pivots.add(r.quote)}
  let via:{rate:number;at:number}|null=null
  for(const p of pivots){if(p===from||p===to)continue
    const a=directRate(rates,from,p),b=directRate(rates,p,to)
    if(a&&b){const at=Math.min(a.at,b.at);if(!via||at>via.at)via={rate:a.rate*b.rate,at}}}
  return via?via.rate:null
}
const pad=(n:number)=>String(n).padStart(2,'0')
const fmtDate=(x:Date)=>`${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}`
const parseDate=(d:string)=>{const [y,m,dd]=d.split('-').map(Number);return new Date(y!,m!-1,dd!)}
/** Majukan tanggal YYYY-MM-DD; bulan/tahun dijepit ke hari terakhir bulan (31 Jan + 1 bulan = 28/29 Feb). */
export function advanceDate(d:string,every:'day'|'week'|'month'|'year',anchorDay?:number):string{
  const x=parseDate(d)
  if(every==='day'){x.setDate(x.getDate()+1);return fmtDate(x)}
  if(every==='week'){x.setDate(x.getDate()+7);return fmtDate(x)}
  const day=anchorDay&&anchorDay>=1&&anchorDay<=31?anchorDay:x.getDate(),month=x.getMonth()+(every==='year'?12:1),year=x.getFullYear()+Math.floor(month/12),tm=month%12,last=new Date(year,tm+1,0).getDate()
  return fmtDate(new Date(year,tm,Math.min(day,last)))
}
/** Rentang kalender [awal, akhir] untuk periode anggaran; minggu dimulai Senin. */
export function periodRange(period:'day'|'week'|'month'|'year',today:string):[string,string]{
  const t=parseDate(today)
  if(period==='day')return [today,today]
  if(period==='week'){const s=new Date(t);s.setDate(t.getDate()-((t.getDay()+6)%7));const e=new Date(s);e.setDate(s.getDate()+6);return [fmtDate(s),fmtDate(e)]}
  if(period==='year')return [`${t.getFullYear()}-01-01`,`${t.getFullYear()}-12-31`]
  return [fmtDate(new Date(t.getFullYear(),t.getMonth(),1)),fmtDate(new Date(t.getFullYear(),t.getMonth()+1,0))]
}
/** Jumlah kemunculan jadwal berulang pada rentang [from,to] (inklusif). */
export function countOccurrences(start:string,repeat:'none'|'weekly'|'monthly'|'yearly',from:string,to:string):number{
  const step={weekly:'week',monthly:'month',yearly:'year'} as const
  if(repeat==='none')return start>=from&&start<=to?1:0
  let n=0,d=start;const anchor=parseDate(start).getDate()
  for(let guard=0;d<=to&&guard<2000;guard++){if(d>=from)n++;const next=advanceDate(d,step[repeat],anchor);if(next<=d)break;d=next}
  return n
}
