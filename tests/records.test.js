'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../records.js');
function memory(){
  const map=new Map();
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
}
const legacy={
  inventory:[{id:'p',name:'Milk',brand:'Test',category:'Cleanser',status:'active',ingredientIds:['i'],
    quantity:1,openedDate:'2026-01-01',paoMonths:3,barcode:'00123'}],
  ingredients:[{id:'i',name:'Aqua'}],categories:['Custom'],
  routines:[{id:'r',name:'AM',days:['Sunday'],timeOfDay:'morning',active:true,steps:[{id:'a',label:'Original'}]}],
  journal:[{id:'j',date:'2026-01-01',notes:'Example'}],
  settings:{lastBackupAt:'2026-01-01'},repurchases:[{id:'buy',productId:'p',name:'Milk'}],
  progress:{'2026-01-04':{r:[true]}},skips:{'2026-01-11':{r:'Busy'}}
};
test('v8 reload preserves links, dates, shopping, skips and the original backup',()=>{
  const storage=memory();
  storage.setItem(R.LEGACY[0],JSON.stringify(legacy));
  const {state}=R.store(storage);
  assert.deepEqual(state,R.store(storage).state);
  for(const k of ['inventory','ingredients','repurchases','journal','routines'])assert.deepEqual(state[k],legacy[k]);
  assert.ok(state.categories.includes('Custom'));
  assert.equal(state.log[1].skip,'Busy');
  assert.equal(state.settings.lastBackupAt,'2026-01-01');
  assert.equal(storage.getItem(R.LEGACY[0]),JSON.stringify(legacy));
});
test('the original Windows format predated tick boxes and quantities',()=>{
  const storage=memory();
  const raw=JSON.stringify({inventory:[{id:'p',name:'Wash',brand:'Test',status:'active'}],
    routines:[{...legacy.routines[0],steps:['Wash']}],journal:[]});
  storage.setItem(R.LEGACY[1],raw);
  const {state}=R.store(storage);
  assert.equal(state.routines[0].steps[0].label,'Wash');
  assert.equal(state.inventory[0].quantity,1);
  assert.equal(storage.getItem(R.LEGACY[1]),raw);
  assert.throws(()=>R.decode({inventory:[],routines:[],journal:[]}));
});
test('malformed data is never replaced on startup',()=>{
  const storage=memory();
  storage.setItem(R.KEY,'{');
  assert.throws(()=>R.store(storage));
  assert.equal(storage.getItem(R.KEY),'{');
});
test('reject partial backups, duplicate codes, invalid dates, and missing links',()=>{
  for(const invalid of [{},[],{routines:[]},{...legacy,ingredients:[]},{...legacy,inventory:[...legacy.inventory,{...legacy.inventory[0],id:'dup'}]},
    {...legacy,inventory:[{...legacy.inventory[0],openedDate:'2026-02-30'}]}]) assert.throws(()=>R.decode(invalid));
});
test('a week round-trips as 14 separate routines and repeat imports match',()=>{
  const s=R.empty();
  const week=R.days.flatMap(day=>['AM','PM'].map(time=>({name:'Daily',day,time,steps:['Cleanse',{label:'Cream',essential:true}]})));
  const rows=R.plan('```json\n'+JSON.stringify({routines:week})+'\n```',s);
  assert.equal(rows.length,14);
  assert.equal(rows[1].timeOfDay,'evening');
  assert.equal(rows[1].steps[1].essential,true);
  for(const r of rows)R.replaceRoutine(s,r);
  for(const r of R.plan(JSON.stringify(week),s))R.replaceRoutine(s,r);
  assert.equal(R.decode(JSON.parse(JSON.stringify(s))).routines.length,14);
  assert.throws(()=>R.plan(JSON.stringify([...week,{name:'Missing'}]),s));
});
test('text format, exact product matching and unknown names',()=>{
  const s=R.decode(legacy);
  const [r]=R.plan('Routine: Test\nTime: PM\nDays: Monday, Sunday\nSteps:\n- Test Milk\n- SPF',s);
  assert.equal(r.steps[0].productId,'p');
  assert.deepEqual(r.days,['Monday','Sunday']);
  assert.equal(r.timeOfDay,'evening');
  assert.ok(R.plan('{"name":"New","steps":[{"label":"SPF","product":"Demo Sun"}]}',s)[0].steps[0].label.includes('Demo Sun'));
});
test('editing a plan preserves completed labels and starts a new checklist',()=>{
  const s=R.decode(legacy);
  R.replaceRoutine(s,{...s.routines[0],steps:[{label:'New',id:'new'}]});
  assert.equal(s.log[0].done[0].label,'Original');
  assert.equal(R.logFor(s,s.routines[0],'2026-01-04'),undefined);
  assert.equal(R.validate(s).log.length,2);
});
test('calendar uses the local day and clamps end of month',()=>{
  assert.equal(R.date(new Date(2026,5,15,0,30)),'2026-06-15');
  assert.equal(R.day('2026-06-15'),'Monday');
  assert.equal(R.useBy({openedDate:'2024-01-31',paoMonths:1}),'2024-02-29');
  assert.equal(R.offset('2026-03-29',1),'2026-03-30');
});
test('restock clears repurchase and depleted dates, a spare preserves the open date',()=>{
  const s=R.decode(legacy),p=s.inventory[0];
  R.stock(s,p,2);
  assert.equal(p.openedDate,'2026-01-01');
  assert.equal(s.repurchases.length,0);
  R.stock(s,p,1);
  assert.equal(p.status,'unopened');
  R.stock(s,p,0);
  assert.equal(s.repurchases.length,1);
  R.stock(s,p,1);
  assert.equal(p.openedDate,'');
  assert.equal(s.repurchases.length,0);
});
test('recovery before restore and stale writes blocked',()=>{
  const storage=memory(),a=R.store(storage),b=R.store(storage);
  a.save(R.decode(legacy));
  assert.throws(()=>b.save(R.empty()));
  a.save(R.empty(),true);
  assert.deepEqual(JSON.parse(storage.getItem(R.RECOVERY)),R.decode(legacy));
});
test('failed save leaves the original intact',()=>{
  const storage=memory(),db=R.store(storage);
  db.save(R.decode(legacy));
  storage.setItem=()=>{throw Error('Quota')};
  assert.throws(()=>db.save(R.empty(),true));
  assert.equal(R.store(storage).state.inventory[0].barcode,'00123');
});
