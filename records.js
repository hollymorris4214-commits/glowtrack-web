/* Storage, calendar and interchange rules. Also exercised directly by node --test. */
const Records = (() => {
  'use strict';
  const KEY = 'glowtrack-web-data-v3';
  const RECOVERY = KEY + '-recovery';
  const LEGACY = ['glowtrack-web-data-v2', 'glowtrack-web-data-v1'];
  const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const slots = ['morning','midday','evening'];
  const statuses = ['active','unopened','testing','paused','depleted','retired'];
  const categories = ['Body care','Cleanser','Fragrance','Hair care','Mask','Moisturiser','Serum','SPF','Toner','Treatment'];
  const uuid = () => crypto.randomUUID();
  const pad = n => String(n).padStart(2,'0');
  const date = (d = new Date()) => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  const local = key => new Date(key + 'T12:00:00');
  const day = key => days[(local(key).getDay()+6)%7];
  function offset(key,amount) {
    const d=local(key);
    d.setDate(d.getDate()+amount);
    return date(d);
  }
  function useBy(p) {
    if (!p.openedDate || !p.paoMonths) return '';
    const d=local(p.openedDate), n=d.getDate();
    d.setMonth(d.getMonth()+p.paoMonths+1,0);
    d.setDate(Math.min(n,d.getDate()));
    return date(d);
  }
  function empty(){
    return {version:3,inventory:[],categories:[...categories],ingredients:[],routines:[],journal:[],
      repurchases:[],log:[],settings:{createdAt:date(),lastBackupAt:''}};
  }
  function check(ok,reason='Invalid GlowTrack backup.') {
    if (!ok) throw new Error(reason);
  }
  const obj = o => !!o && typeof o==='object' && !Array.isArray(o);
  const str = s => typeof s==='string';
  const name = s => str(s) && !!s.trim();
  const isDate = s => str(s) && /^\d{4}-\d{2}-\d{2}$/.test(s) && date(local(s))===s;
  const code = s => String(s||'').replace(/\s/g,'');
  const lists = (a,b) => a.length===b.length && a.every(x=>b.includes(x));
  const unique = a => new Set(a).size===a.length;
  const same = (a,b) => a.trim().toLowerCase()===b.trim().toLowerCase();
  const keyValid = v => name(v) && !['__proto__','prototype','constructor'].includes(v);
  function records(a,key){
    check(Array.isArray(a) && a.every(x=>obj(x)&&keyValid(x.id)) && unique(a.map(x=>x.id)), 'Missing or duplicate IDs in '+key+'.');
  }
  const strings = (x,keys) => check(keys.every(k=>x[k]===undefined || str(x[k])), 'Unexpected text field.');
  function validate(s) {
    check(obj(s)&&s.version===3);
    for(const key of ['inventory','ingredients','routines','journal','repurchases']) records(s[key],key);
    check(Array.isArray(s.categories)&&s.categories.every(name)&&unique(s.categories.map(x=>x.toLowerCase())), 'Check category names.');
    check(obj(s.settings)&&isDate(s.settings.createdAt)&&(!s.settings.lastBackupAt||isDate(s.settings.lastBackupAt)));
    for(const i of s.ingredients){
      check(name(i.name),'Missing ingredient name.');
      strings(i,['overview','effects']);
    }
    const codes=s.inventory.map(x=>code(x.barcode)).filter(Boolean);
    check(unique(codes),'More than one product has the same barcode.');
    for(const p of s.inventory){
      check(name(p.name)&&str(p.brand)&&statuses.includes(p.status)&&Number.isSafeInteger(p.quantity)&&p.quantity>=0,'Check product name, brand, status and quantity.');
      strings(p,['barcode','category','size','notes','openedDate','expiryDate','photo','shape']);
      check([p.openedDate,p.expiryDate].every(v=>!v||isDate(v))&&Number.isInteger(p.paoMonths)&&p.paoMonths>=0&&p.paoMonths<=1200,'Check opening and expiry dates.');
      check(Array.isArray(p.ingredientIds)&&p.ingredientIds.every(id=>s.ingredients.some(i=>i.id===id)),'A linked ingredient is missing.');
      check(!p.photo||(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.photo)&&p.photo.length<=150000),'Invalid product photo.');
      check(!p.shape||['auto','pump','cream','dropper','fluid'].includes(p.shape),'Unknown bottle style.');
      check(p.low===undefined||typeof p.low==='boolean');
    }
    for(const r of s.routines){
      check(name(r.name)&&slots.includes(r.timeOfDay)&&typeof r.active==='boolean'&&Array.isArray(r.days)&&r.days.every(d=>days.includes(d)),'Check routine name, time and weekdays.');
      records(r.steps,'routine steps');
      for(const step of r.steps){
        check(name(step.label)&&(!step.productId||keyValid(step.productId))&&(step.essential===undefined||typeof step.essential==='boolean'),'Invalid routine step.');
      }
    }
    for(const j of s.journal){
      check(isDate(j.date)&&str(j.notes),'Check journal dates and notes.');
      strings(j,['skinCondition']);
      for(const k of ['mood','hydration','sleepHours']){
        const v=j[k];
        if(v!=null && v!=='')check((str(v)||typeof v==='number')&&Number.isFinite(+v)&&+v>=(k==='sleepHours'?0:1)&&+v<=(k==='sleepHours'?24:5),'Invalid journal score.');
      }
    }
    for(const x of s.repurchases){
      check(name(x.name)||keyValid(x.productId),'Invalid shopping list item.');
      strings(x,['brand','name','reason','productId','category','barcode','createdAt']);
    }
    check(Array.isArray(s.log),'Missing routine history.');
    for(const l of s.log){
      check(obj(l)&&isDate(l.date)&&name(l.name)&&keyValid(l.routineId)&&slots.includes(l.slot)&&Array.isArray(l.done)&&l.done.every(x=>obj(x)&&keyValid(x.id)&&name(x.label))&&str(l.skip),'Invalid routine history.');
      for(const step of l.done)strings(step,['product']);
      check(l.legacy===undefined||Array.isArray(l.legacy)&&l.legacy.every(v=>typeof v==='boolean'||v===null));
    }
    return s;
  }
  function decode(input,fromFirstVersion=false){
    check(obj(input));
    if(input.version===3) return validate(input);
    // The first Windows build stored plain step strings and had no progress field.
    const original=Object.keys(input).length===3&&
      ['inventory','routines','journal'].every(k=>Array.isArray(input[k]))&&
      input.inventory.every(p=>obj(p)&&!('quantity' in p)&&!('barcode' in p))&&
      input.routines.every(r=>obj(r)&&Array.isArray(r.steps)&&r.steps.every(str));
    if(original&&(fromFirstVersion||input.inventory.length||input.routines.length||input.journal.length)){
      input={...input,progress:{}};
    }
    check(input.version===undefined && ['inventory','routines','journal'].every(k=>Array.isArray(input[k])) && obj(input.progress),
      'This is not a complete GlowTrack backup. To add routines use Plan, then Import plan.');
    const s={...empty(),...structuredClone(input),version:3};
    check(obj(s.settings)&&obj(input.skips??{})&&Array.isArray(s.categories)&&Array.isArray(s.ingredients),'Check backup fields.');
    s.settings={...empty().settings,...s.settings};
    for(const p of s.inventory){
      check(obj(p)&&name(p.name)&&str(p.brand));
      p.quantity??=p.status==='depleted'?0:1;
      p.status??=p.quantity?'active':'depleted';
      p.ingredientIds??=[];
      p.paoMonths??=p.periodAfterOpeningMonths??0;
      if(p.category && !s.categories.includes(p.category))s.categories.push(p.category);
    }
    for(const r of s.routines){
      check(obj(r)&&Array.isArray(r.steps));
      r.active??=true;
      r.steps=r.steps.map(x=>str(x)?{id:uuid(),label:x}:x);
    }
    validate(s);
    // Freeze the best available labels before an old plan can be edited.
    for(const key of new Set([...Object.keys(s.progress),...Object.keys(s.skips||{})])){
      const ticks=s.progress[key]??{},skips=s.skips?.[key]??{};
      check(isDate(key)&&obj(ticks)&&obj(skips),'Invalid routine dates.');
      for(const id of new Set([...Object.keys(ticks),...Object.keys(skips)])){
        const r=s.routines.find(x=>x.id===id);
        const legacy=Object.hasOwn(ticks,id)?ticks[id]:[];
        const skip=Object.hasOwn(skips,id)?skips[id]:'';
        check(Array.isArray(legacy)&&str(skip),'Invalid progress.');
        const done=legacy.flatMap((v,i)=>v?[{id:r?.steps[i]?.id||uuid(),label:r?.steps[i]?.label||'Previous step '+(i+1)}]:[]);
        s.log.push({date:key,routineId:id,name:r?.name||'Previous routine',slot:r?.timeOfDay||'morning',done,skip,legacy});
      }
    }
    delete s.skips;
    delete s.progress;
    return validate(s);
  }
  function store(storage){
    let raw=storage.getItem(KEY);
    const legacy=raw===null ? LEGACY.map(k=>storage.getItem(k)).find(v=>v!==null) : null;
    const initial=raw??legacy;
    const state=initial==null?empty():decode(JSON.parse(initial),raw===null&&storage.getItem(LEGACY[0])===null);
    function save(s,checkpoint=false){
      const next=JSON.stringify(validate(s));
      check(raw===storage.getItem(KEY),'GlowTrack changed in another tab. Reopen it before editing.');
      if(checkpoint)storage.setItem(RECOVERY,raw??JSON.stringify(state));
      storage.setItem(KEY,next);
      raw=next;
    }
    if(legacy)save(state);
    return {state,save};
  }
  function parse(text){
    const raw=text.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'');
    check(raw.length>0,'Paste something first.');
    try{return JSON.parse(raw)}catch{throw Error('Check the JSON for missing commas, extra text or smart quotes.')}
  }
  function slotOf(value){
    const v=String(value||'morning').trim().toLowerCase();
    if(['morning','am','a.m.'].includes(v))return 'morning';
    if(['evening','pm','night','p.m.'].includes(v))return 'evening';
    if(['midday','lunch','noon','afternoon'].includes(v))return 'midday';
    throw Error('Choose morning, midday or evening.');
  }
  function weekdays(value){
    if(value==null)return [...days];
    if(str(value)){
      if(/^(daily|all|every day|everyday)$/i.test(value))return [...days];
      if(/^weekdays?$/i.test(value))return days.slice(0,5);
      if(/^weekends?$/i.test(value))return days.slice(5);
      value=value.split(/[,\s/]+/).filter(Boolean);
    }
    check(Array.isArray(value)&&value.length,'Include at least one weekday.');
    return [...new Set(value.map(v=>{
      const d=days.find(x=>name(v)&&(same(x,v)||same(x.slice(0,3),v)));
      check(d,'Check the weekdays. Use Monday, Tuesday and so on.');
      return d;
    }))];
  }
  function plan(text,s){
    const raw=text.trim();
    let rows;
    if(/^[\[{\x60]/.test(raw)){
      const v=parse(raw);
      check(!v?.inventory&&!v?.journal,'Use More to restore a full backup.');
      rows=Array.isArray(v)?v:v?.routines??[v];
    }else{
      rows=raw.split(/^(?=routine\s*:)/im).filter(name).map(block=>{
        const lines=block.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
        const field=k=>lines.find(l=>l.toLowerCase().startsWith(k+':'))?.split(':').slice(1).join(':').trim();
        return {name:field('routine')||lines[0],days:field('days'),time:field('time'),
          steps:lines.slice(1).filter(x=>! /^(time|days|steps)\s*:/i.test(x)).map(x=>x.replace(/^([-*]|\d+[.)])\s*/,''))};
      });
    }
    check(Array.isArray(rows)&&rows.length,'Paste at least one routine.');
    const drafts=[];
    for(const row of rows){
      const n=row?.name||row?.routine||row?.title;
      check(name(n)&&Array.isArray(row.steps)&&row.steps.length,'Every routine needs a name and steps.');
      const r={name:n.trim(),timeOfDay:slotOf(row.timeOfDay||row.time||row.slot),days:weekdays(row.days??row.day),active:true};
      const matches=x=>same(x.name,r.name)&&x.timeOfDay===r.timeOfDay&&lists(x.days,r.days);
      check(!drafts.some(matches),'Two routines have the same name, time and days.');
      const old=s.routines.find(matches);
      r.id=old?.id||uuid();
      r.steps=row.steps.map(x=>{
        const label=str(x)?x:x?.label||x?.name;
        check(name(label)&&(!obj(x)||x.essential===undefined||typeof x.essential==='boolean'),'Each step needs a label. Essential must be true or false.');
        check(!x.product||name(x.product),'Use a product name to link a step.');
        const product=s.inventory.find(i=>x.productId?i.id===x.productId:same(i.brand+' '+i.name,x.product||label));
        check(!x.productId||product,'Unknown linked product.');
        const previous=old?.steps.find(a=>same(a.label,label));
        const detail=x.product&&!product&&!label.toLowerCase().includes(x.product.toLowerCase())?' · '+x.product:'';
        return {id:uuid(),label:label.trim()+detail,productId:product?.id||(!x.product&&previous?.productId)||'',essential:x.essential??previous?.essential??false};
      });
      drafts.push(r);
    }
    return drafts;
  }
  function logFor(s,r,key,create=false){
    let l=s.log.find(x=>x.date===key&&x.routineId===r.id&&!x.archived);
    if(!l&&create){
      l={date:key,routineId:r.id,name:r.name,slot:r.timeOfDay,done:[],skip:''};
      s.log.push(l);
    }
    return l;
  }
  function replaceRoutine(s,r){
    const i=s.routines.findIndex(x=>x.id===r.id);
    if(i<0)s.routines.push(r);
    else{
      for(const l of s.log)if(l.routineId===r.id)l.archived=true;
      s.routines[i]=r;
    }
  }
  function shop(s,p){
    if(!s.repurchases.some(x=>x.productId===p.id))s.repurchases.push({id:uuid(),productId:p.id,name:p.name,brand:p.brand,barcode:p.barcode||'',createdAt:date()});
  }
  function stock(s,p,qty){
    const old=p.quantity;
    p.quantity=qty;
    if(qty>old)s.repurchases=s.repurchases.filter(x=>x.productId!==p.id&&(!p.barcode||p.barcode!==x.barcode));
    if(!qty){
      p.status='depleted';
      p.low=false;
      shop(s,p);
    }else if(!old||qty<old){
      p.status='unopened';
      p.openedDate='';
      p.low=false;
    }
  }
  return {KEY,RECOVERY,LEGACY,days,slots,statuses,uuid,date,day,offset,local,useBy,empty,check,code,same,
    validate,decode,store,parse,plan,logFor,replaceRoutine,shop,stock};
})();
if(typeof module!=='undefined')module.exports=Records;
