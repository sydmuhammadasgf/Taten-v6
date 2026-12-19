import test from 'node:test'
import assert from 'node:assert/strict'
import {CURRENCIES,parseMinor,formatMoney,pct,splitMinor,convertMinor,installment,findRate,directRate,advanceDate,periodRange,countOccurrences} from '../money.ts'

test('14 mata uang PRD tersedia',()=>assert.equal(Object.keys(CURRENCIES).length,14))
test('parse angka Indonesia dan internasional',()=>{
  assert.equal(parseMinor('1.234,56','SAR'),123456)
  assert.equal(parseMinor('1,234.56','USD'),123456)
  assert.equal(parseMinor('1.234','IDR'),1234)
  assert.equal(parseMinor('-12,50','SAR'),-1250)
  assert.equal(parseMinor('12,34','IDR'),null)
  assert.equal(parseMinor('1.2.3','SAR'),null)
  assert.equal(parseMinor('abc','IDR'),null)
})
test('presisi mata uang tanpa desimal dan dua desimal',()=>{
  assert.equal(parseMinor('1250','IDR'),1250)
  assert.equal(parseMinor('12.5','USD'),1250)
  assert.equal(formatMoney(123456,'SAR'),'SAR 1.234,56')
  assert.equal(formatMoney(1234,'IDR'),'IDR 1.234')
})
test('persentase aman dan clamp',()=>{
  assert.equal(pct(1,0),0)
  assert.equal(pct(150,100,[0,100]),100)
  assert.equal(pct(25,100),25)
})
test('pembagian minor unit tidak kehilangan nilai',()=>{
  assert.deepEqual(splitMinor(10,3),[4,3,3])
  assert.deepEqual(splitMinor(-5,2),[-3,-2])
  assert.equal(splitMinor(10,3).reduce((a,b)=>a+b,0),10)
  assert.deepEqual(splitMinor(10,0),[])
})
test('konversi kurs lintas presisi',()=>{
  assert.equal(convertMinor(10000,'USD','IDR',15000),1500000)
  assert.equal(convertMinor(10000,'IDR','USD',0.0000666667),67)
  assert.throws(()=>convertMinor(100,'USD','IDR',0),RangeError)
  assert.throws(()=>convertMinor(Number.MAX_SAFE_INTEGER,'USD','IDR',1e9),RangeError)
})
test('cicilan anuitas termasuk bunga nol',()=>{
  assert.equal(installment(120000,0,12),10000)
  assert.ok(installment(120000,12,12)>10000)
  assert.equal(installment(120000,12,0),0)
})
test('konversi dua arah konsisten dalam toleransi pembulatan',()=>{
  const usd=convertMinor(1800000,'IDR','USD',1/18000)
  assert.equal(usd,10000)
  const idr=convertMinor(usd,'USD','IDR',18000)
  assert.equal(idr,1800000)
})
test('kurs negatif, nol, NaN, dan nominal tidak aman ditolak',()=>{
  for(const rate of [0,-1,NaN,Infinity]) assert.throws(()=>convertMinor(100,'IDR','USD',rate),RangeError)
  assert.throws(()=>convertMinor(Number.MAX_SAFE_INTEGER+1,'IDR','USD',1),RangeError)
})
test('pembulatan mata uang tanpa pecahan dan presisi dua digit',()=>{
  assert.equal(convertMinor(1,'IDR','USD',0.5),50)
  assert.equal(convertMinor(100,'USD','IDR',15000),15000)
})

const R=(base,quote,rate,at,manual=false)=>({base,quote,rate,at,manual})
test('findRate: langsung, terbalik, terbaru menang, perantara',()=>{
  assert.equal(findRate([],'USD','USD'),1)
  assert.equal(findRate([R('IDR','USD',0.0001,1)],'IDR','USD'),0.0001)
  assert.equal(findRate([R('IDR','USD',0.0001,1)],'USD','IDR'),1/0.0001)
  assert.equal(findRate([R('IDR','USD',0.0001,1),R('USD','IDR',20000,2)],'USD','IDR'),20000)
  assert.equal(findRate([R('USD','IDR',20000,2),R('IDR','USD',0.00006,1)],'IDR','USD'),1/20000)
  assert.equal(findRate([R('USD','IDR',16000,1),R('USD','SAR',3.75,1)],'SAR','IDR'),16000/3.75)
  assert.equal(findRate([R('USD','IDR',16000,1)],'SAR','IDR'),null)
  assert.equal(findRate([R('USD','IDR',0,1),R('USD','IDR',NaN,2)],'USD','IDR'),null)
  assert.equal(directRate([R('USD','IDR',16000,1,true)],'USD','IDR').manual,true)
})
test('advanceDate menjepit akhir bulan dan melewati tahun kabisat',()=>{
  assert.equal(advanceDate('2026-01-31','month'),'2026-02-28')
  assert.equal(advanceDate('2028-01-31','month'),'2028-02-29')
  assert.equal(advanceDate('2026-12-31','month'),'2027-01-31')
  assert.equal(advanceDate('2028-02-29','year'),'2029-02-28')
  assert.equal(advanceDate('2026-12-31','day'),'2027-01-01')
  assert.equal(advanceDate('2026-12-28','week'),'2027-01-04')
  assert.equal(advanceDate('2026-02-28','month',31),'2026-03-31')
  assert.equal(advanceDate('2026-03-31','month',31),'2026-04-30')
})
test('periodRange: hari, minggu (Senin), bulan, tahun',()=>{
  assert.deepEqual(periodRange('day','2026-12-19'),['2026-12-19','2026-12-19'])
  assert.deepEqual(periodRange('week','2026-12-19'),['2026-12-14','2026-12-20'])
  assert.deepEqual(periodRange('week','2026-12-20'),['2026-12-14','2026-12-20'])
  assert.deepEqual(periodRange('month','2028-02-10'),['2028-02-01','2028-02-29'])
  assert.deepEqual(periodRange('year','2026-12-19'),['2026-01-01','2026-12-31'])
})
test('countOccurrences untuk proyeksi arus kas',()=>{
  assert.equal(countOccurrences('2026-12-25','none','2026-12-19','2027-01-17'),1)
  assert.equal(countOccurrences('2026-12-01','none','2026-12-19','2027-01-17'),0)
  assert.equal(countOccurrences('2026-12-01','monthly','2026-12-19','2027-03-19'),3)
  assert.equal(countOccurrences('2026-12-20','weekly','2026-12-19','2027-01-17'),5)
  assert.equal(countOccurrences('2026-01-31','monthly','2026-02-01','2026-03-31'),2)
  assert.equal(countOccurrences('2026-01-31','monthly','2026-03-30','2026-03-31'),1)
})
