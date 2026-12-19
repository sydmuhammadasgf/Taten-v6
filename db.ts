import Dexie,{type Table} from 'dexie'
import {CURRENCIES,type CurrencyCode,type Minor} from './money'
export type ID=string
export interface Account{id:ID;name:string;type:'bank'|'cash'|'ewallet'|'savings'|'business'|'debit'|'credit';currency:CurrencyCode;openingMinor:Minor;archived:boolean;createdAt:number}
export interface Category{id:ID;kind:'income'|'expense';name:string;parentId?:ID;custom:boolean;favorite:boolean}
export interface Tx{id:ID;kind:'income'|'expense'|'transfer';accountId:ID;toAccountId?:ID;toAmountMinor?:Minor;toCurrency?:CurrencyCode;exchangeRate?:number;categoryId?:ID;amountMinor:Minor;currency:CurrencyCode;date:string;note?:string;method?:string;receipt?:Blob;recurringId?:ID;hash:string;createdAt:number;updatedAt:number;deleted?:boolean}
export interface Recurring{id:ID;template:Omit<Tx,'id'|'date'|'hash'|'createdAt'|'updatedAt'>;every:'day'|'week'|'month'|'year';next:string;active:boolean;anchorDay?:number}
export interface Budget{id:ID;categoryId?:ID;period:'day'|'week'|'month'|'year';limitMinor:Minor;currency:CurrencyCode;start:string}
export interface Goal{id:ID;name:string;kind:string;targetMinor:Minor;savedMinor:Minor;currency:CurrencyCode;deadline?:string}
export interface Bill{id:ID;name:string;amountMinor:Minor;currency:CurrencyCode;dueDate:string;every?:'month'|'year';status:'unpaid'|'paid'|'late'}
export interface Debt{id:ID;direction:'owe'|'owed';party:string;principalMinor:Minor;paidMinor:Minor;currency:CurrencyCode;date:string;due?:string}
export interface Asset{id:ID;name:string;kind:string;valueMinor:Minor;currency:CurrencyCode;history:{t:number;v:Minor}[]}
export interface Investment{id:ID;name:string;kind:string;costMinor:Minor;valueMinor:Minor;currency:CurrencyCode;lots:{t:number;side:'buy'|'sell';minor:Minor}[]}
/** rate = unit quote untuk setiap 1 unit base. */
export interface Rate{id:string;base:CurrencyCode;quote:CurrencyCode;rate:number;at:number;manual:boolean}
export interface Setting{key:string;value:unknown}
export interface AuditLog{id?:number;at:number;action:string;entity:string;ref?:string}
export interface BackupMeta{id:ID;at:number;target:'local'|'cloud';ok:boolean;bytes:number}
export interface Subscription{id:ID;name:string;amountMinor:Minor;currency:CurrencyCode;nextDate:string;cycle:'week'|'month'|'year';category:string;active:boolean;createdAt:number}
export interface FinanceNote{id:ID;title:string;body:string;tag:string;createdAt:number;updatedAt:number}
export interface Challenge{id:ID;name:string;start:string;end:string;targetDays:number;active:boolean;createdAt:number}
export interface Milestone{id:ID;name:string;targetMinor:Minor;currentMinor:Minor;currency:CurrencyCode;dueDate?:string;completed:boolean;createdAt:number}
export interface EmergencyFund{id:ID;monthlyEssentialMinor:Minor;currency:CurrencyCode;targetMonths:number;currentMinor:Minor;updatedAt:number}
export interface ForecastEvent{id:ID;name:string;kind:'income'|'expense';amountMinor:Minor;currency:CurrencyCode;date:string;repeat:'none'|'weekly'|'monthly'|'yearly';active:boolean}
class TatenDB extends Dexie{
  accounts!:Table<Account,ID>;categories!:Table<Category,ID>;tx!:Table<Tx,ID>;recurring!:Table<Recurring,ID>
  budgets!:Table<Budget,ID>;goals!:Table<Goal,ID>;bills!:Table<Bill,ID>;debts!:Table<Debt,ID>
  assets!:Table<Asset,ID>;investments!:Table<Investment,ID>;rates!:Table<Rate,string>
  settings!:Table<Setting,string>;audit!:Table<AuditLog,number>;backups!:Table<BackupMeta,ID>;subscriptions!:Table<Subscription,ID>;notes!:Table<FinanceNote,ID>;challenges!:Table<Challenge,ID>;milestones!:Table<Milestone,ID>;emergencyFunds!:Table<EmergencyFund,ID>;forecastEvents!:Table<ForecastEvent,ID>
  constructor(){super('taten')
    this.version(1).stores({
      accounts:'id,type,currency,archived',categories:'id,kind,parentId',
      tx:'id,accountId,categoryId,date,kind,hash,[accountId+date],updatedAt',recurring:'id,next,active',
      budgets:'id,categoryId,period',goals:'id,deadline',bills:'id,dueDate,status',debts:'id,direction,due',
      assets:'id,kind',investments:'id,kind',rates:'id,[base+quote],at',settings:'key',audit:'++id,at,entity',backups:'id,at'})
    this.version(2).stores({
      accounts:'id,type,currency,archived',categories:'id,kind,parentId',
      tx:'id,accountId,toAccountId,categoryId,date,kind,hash,[accountId+date],updatedAt',recurring:'id,next,active',
      budgets:'id,categoryId,period',goals:'id,deadline',bills:'id,dueDate,status',debts:'id,direction,due',
      assets:'id,kind',investments:'id,kind',rates:'id,[base+quote],at',settings:'key',audit:'++id,at,entity',backups:'id,at',
      subscriptions:'id,nextDate,active,category',notes:'id,updatedAt,tag'}).upgrade(async tx=>{
      const table=tx.table('rates'),old=await table.toArray();await table.clear();
      const migrated=old.filter((r:any)=>Number.isFinite(r.rate)&&r.rate>0).map((r:any)=>({...r,id:`${r.base}-${r.quote}`,rate:1/r.rate}));
      if(migrated.length)await table.bulkPut(migrated)
    })
    this.version(3).stores({
      accounts:'id,type,currency,archived',categories:'id,kind,parentId',
      tx:'id,accountId,toAccountId,categoryId,date,kind,hash,[accountId+date],updatedAt',recurring:'id,next,active',
      budgets:'id,categoryId,period',goals:'id,deadline',bills:'id,dueDate,status',debts:'id,direction,due',
      assets:'id,kind',investments:'id,kind',rates:'id,[base+quote],at',settings:'key',audit:'++id,at,entity',backups:'id,at',
      subscriptions:'id,nextDate,active,category',notes:'id,updatedAt,tag',challenges:'id,start,end,active',
      milestones:'id,dueDate,completed',emergencyFunds:'id,currency',forecastEvents:'id,date,kind,active'
    })
  }
}
export const db=new TatenDB()
export const uid=()=>crypto.randomUUID()
/** Kunci deteksi transaksi ganda: akun+tanggal+jumlah+catatan ternormalisasi. */
export const txHash=(t:Pick<Tx,'accountId'|'date'|'amountMinor'|'note'|'kind'> & Partial<Pick<Tx,'toAccountId'|'categoryId'>>)=>[t.kind,t.accountId,t.toAccountId??'',t.date,t.amountMinor,t.categoryId??'',(t.note??'').trim().toLowerCase()].join('|')
export async function getSetting<T>(k:string,d:T):Promise<T>{const r=await db.settings.get(k);return (r?.value as T)??d}
export const setSetting=(k:string,value:unknown)=>db.settings.put({key:k,value})
export const logAudit=(action:string,entity:string,ref?:string)=>db.audit.add({at:Date.now(),action,entity,ref})
/** Saldo = saldo awal + masuk − keluar ± transfer; dihitung dari integer, tidak disimpan. */
export async function accountBalance(a:Account):Promise<Minor>{
  let b=a.openingMinor
  await db.tx.where('accountId').equals(a.id).filter(t=>!t.deleted).each(t=>{b+=t.kind==='income'?t.amountMinor:-t.amountMinor})
  await db.tx.where('kind').equals('transfer').filter(t=>!t.deleted&&t.toAccountId===a.id).each(t=>{if((t.toCurrency??t.currency)===a.currency)b+=t.toAmountMinor??t.amountMinor})
  return b
}
/** Ambil kurs online untuk satu mata uang dasar. Kurs manual tidak ditimpa. */
export async function refreshRates(base:CurrencyCode):Promise<{saved:number;keptManual:number}>{
  const res=await fetch(`https://open.er-api.com/v6/latest/${base}`)
  if(!res.ok)throw new Error('HTTP '+res.status)
  const j=await res.json()
  if(j?.result!=='success'||!j.rates)throw new Error('Kurs tidak valid')
  const manual=new Set((await db.rates.filter(r=>r.manual).toArray()).map(r=>r.id)),now=Date.now(),rows:Rate[]=[]
  let keptManual=0
  for(const c of Object.keys(CURRENCIES) as CurrencyCode[]){
    const v=j.rates[c];if(c===base||!Number.isFinite(v)||!(v>0))continue
    const id=`${base}-${c}`;if(manual.has(id)){keptManual++;continue}
    rows.push({id,base,quote:c,rate:v,at:now,manual:false})}
  if(rows.length)await db.rates.bulkPut(rows)
  return {saved:rows.length,keptManual}
}
/** Data Integrity Check dasar: transaksi yatim & jumlah non-integer. */
export async function integrityCheck(){
  const accounts=await db.accounts.toArray(),ids=new Set(accounts.map(a=>a.id)),issues:string[]=[]
  for(const a of accounts)if(!Number.isSafeInteger(a.openingMinor))issues.push(`Rekening ${a.name} memiliki saldo awal tidak valid`)
  await db.tx.each(t=>{if(t.deleted)return;if(!ids.has(t.accountId))issues.push(`Transaksi ${t.id} tanpa rekening`);if(t.kind==='transfer'&&(!t.toAccountId||!ids.has(t.toAccountId)))issues.push(`Transfer ${t.id} tanpa rekening tujuan`);if(t.kind==='transfer'&&t.toCurrency&&t.toCurrency!==t.currency&&(!Number.isSafeInteger(t.toAmountMinor)||!Number.isFinite(t.exchangeRate)||Number(t.exchangeRate)<=0))issues.push(`Transfer beda mata uang ${t.id} belum memiliki nominal tujuan/kurs yang valid`);if(!Number.isSafeInteger(t.amountMinor)||t.amountMinor<=0)issues.push(`Transaksi ${t.id} jumlah tidak valid`);if(!/^\d{4}-\d{2}-\d{2}$/.test(t.date))issues.push(`Transaksi ${t.id} tanggal tidak valid`)})
  await db.debts.each(d=>{if(!Number.isSafeInteger(d.principalMinor)||!Number.isSafeInteger(d.paidMinor)||d.principalMinor<0||d.paidMinor<0||d.paidMinor>d.principalMinor)issues.push(`Catatan utang/piutang ${d.party} memiliki nilai pembayaran tidak valid`)})
  await db.goals.each(g=>{if(!Number.isSafeInteger(g.targetMinor)||!Number.isSafeInteger(g.savedMinor)||g.targetMinor<=0||g.savedMinor<0)issues.push(`Target tabungan ${g.name} memiliki nilai tidak valid`)})
  return issues
}
