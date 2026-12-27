(() => {
'use strict';
const R=Records, {uuid,date,offset,day,check,same}=R;
const $=s=>document.querySelector(s);
const main=$('#main'), editor=$('#editor'), toast=$('#notice');
const h=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const by=(list,id)=>list.find(x=>x.id===id);
const label=p=>[p?.brand,p?.name].filter(Boolean).join(' ');
const cap=s=>s[0].toUpperCase()+s.slice(1);
const fmt=(key,options={day:'numeric',month:'short'})=>R.local(key).toLocaleDateString('en-GB',options);
const full=key=>fmt(key,{day:'numeric',month:'short',year:'numeric'});
const btn=(a,text,id='',cls='')=>`<button type="button" data-act="${a}" data-id="${h(id)}" class="${cls}">${text}</button>`;
const primary=(a,text,id)=>btn(a,text,id,'primary');
const options=(values,v)=>values.map(x=>`<option value="${h(x)}" ${v===x?'selected':''}>${h(x?cap(x):'None')}</option>`).join('');
const field=(title,k,v='',type='text',extra='')=>`<label>${title}<input type="${type}" name="${k}" value="${h(v)}" ${extra}></label>`;
const area=(title,k,v='',extra='')=>`<label>${title}<textarea name="${k}" rows="3" ${extra}>${h(v)}</textarea></label>`;
const select=(title,k,opts)=>`<label>${title}<select name="${k}">${opts}</select></label>`;
const tick=(title,k,v,on)=>`<label class="check"><input type="checkbox" name="${k}" value="${h(v)}" ${on?'checked':''}>${h(title)}</label>`;
const hint=text=>`<p class="hint">${h(text)}</p>`;
const block=(title,content)=>`<section><h3>${title}</h3>${content}</section>`;
const bar=(title,actions)=>`<div class="bar"><h2>${title}</h2>${actions}</div>`;
const autoSlot=()=>new Date().getHours()>=16||new Date().getHours()<4?'evening':'morning';
const views=['Today','Shelf','Plan','Journal','More'];
const icons=['M3 17h18M6 14a6 6 0 0112 0M12 2v3M3 6l2 2M21 6l-2 2M7 21h10',
 'M3 20h18M5 17V7h6v10H5M6 4h4M15 17V9h5v8h-5M16 6h3',
 'M4 5h16v16H4ZM4 10h16M8 3v5M16 3v5M8 15h2M14 15h2',
 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
 'M4 12h.5M12 12h.5M20 12h.5'];
let db,state,view='Today',today=date(),slot=autoSlot(),busy=false,chosen=today,search='',filter='',toastTimer;
let submitAction,lastPeriod=autoSlot();
function notice(text){
  clearTimeout(toastTimer);
  toast.textContent=text;
  toastTimer=setTimeout(()=>toast.textContent='',3600);
}
function error(e){
  const msg=e.name==='QuotaExceededError'?'Device storage is full. Nothing saved. Export a backup and reduce product photos.':e.message;
  if(editor.open)$('#form-error').textContent=msg;
  else notice(msg);
}
function commit(edit,checkpoint=false){
  const next=structuredClone(state);
  edit(next);
  db.save(next,checkpoint);
  state=next;
  editor.close();
  render();
}
function modal(title,body,save,action){
  editor.innerHTML=`<div class="bar"><h2 id="title">${h(title)}</h2>${btn('close','Close')}</div>
    <form>${body}<p role="alert" id="form-error"></p>${action?`<footer><button class="primary" type="submit">${save}</button></footer>`:''}</form>`;
  submitAction=action;
  editor.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    const form=e.currentTarget,b=form.querySelector('[type=submit]'),fn=submitAction;
    if(!fn||b.disabled)return;
    b.disabled=true;
    try{await fn(new FormData(form),form)}catch(err){error(err)}finally{b.disabled=false}
  };
  if(!editor.open)editor.showModal();
  editor.scrollTop=0;
}
function ask(title,copy,action,save='Confirm'){
  modal(title,`<p>${h(copy)}</p>`,save,action);
}
function remove(kind,id){
  ask('Delete this record?','This removes it from your current list. Logged steps will stay in your journal.',()=>commit(s=>{
    if(kind==='inventory'){
      s.repurchases=s.repurchases.filter(x=>x.productId!==id);
      for(const r of s.routines)for(const x of r.steps)if(x.productId===id)x.productId='';
    }
    if(kind==='ingredients')for(const p of s.inventory)p.ingredientIds=p.ingredientIds.filter(i=>i!==id);
    if(kind==='categories')for(const p of s.inventory)if(p.category===id)p.category='';
    s[kind]=s[kind].filter(x=>(kind==='categories'?x:x.id)!==id);
  }),'Delete');
}
function go(v){
  editor.close();
  view=v;
  if(view==='Today')slot=autoSlot();
  if(view==='Plan')chosen=today;
  render();
  window.scrollTo(0,0);
}
function render(){
  $('#date').textContent=fmt(today,{weekday:'long',day:'numeric',month:'short'});
  $('#nav').innerHTML=views.map((v,i)=>`<button data-act="go" data-id="${v}" ${view===v?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[i]}"/></svg>${v}</button>`).join('');
  main.innerHTML=({Today:todayView,Shelf:shelfView,Plan:planView,Journal:journalView,More:moreView})[view]();
}
function refresh(){
  if(!state||editor.open)return;
  if(today!==date()||lastPeriod!==autoSlot()){
    const newDay=today!==date();
    if(newDay)today=chosen=date();
    slot=lastPeriod=autoSlot();
    busy=false;
    if(newDay||view==='Today')render();
  }
}
function shape(p,text){
  const q=(label(p)+' '+(p?.category||'')+' '+text).toLowerCase();
  if(p?.shape&&p.shape!=='auto')return p.shape;
  if(/spf|protect|sun|anthelios/.test(q))return 'fluid';
  if(/cream|moist|byoma|balm/.test(q))return 'cream';
  if(/serum|treat|oil|toner/.test(q))return 'dropper';
  return 'pump';
}
function artwork(p,text=''){
  if(p?.photo)return `<img src="${h(p.photo)}" alt="">`;
  const type=shape(p,text);
  const sizes={pump:'96 210',cream:'84 171',fluid:'93 157',dropper:'85 182'};
  const named=({pump:/cerave/i,cream:/byoma/i,fluid:/la roche|anthelios/i})[type]?.test(p?.brand||text);
  const id=named?'g-'+type:'plain-'+type;
  return `<svg class="${h(type)}" aria-hidden="true" viewBox="0 0 ${sizes[type]||sizes.pump}"><use href="#${h(type==='dropper'?'g-dropper':id)}"/></svg>`;
}
function due(p){
  return [p.expiryDate,R.useBy(p)].filter(Boolean).sort()[0]||'';
}
function warning(p){
  const d=due(p);
  if(!d||!p.quantity||p.status==='retired'||d>offset(today,30))return '';
  return (d<today?'Overdue since ':d===today?'Due today, ':'Due ')+full(d);
}
function scheduled(key){
  return state.routines.filter(r=>r.active&&r.days.includes(day(key)));
}
function todayView(){
  const todays=scheduled(today);
  const slots=R.slots.filter(k=>k!=='midday'||todays.some(r=>r.timeOfDay===k));
  if(!slots.includes(slot))slot=autoSlot();
  const routines=todays.filter(r=>r.timeOfDay===slot);
  const subset=r=>busy&&r.steps.some(x=>x.essential)?r.steps.filter(x=>x.essential):r.steps;
  const rows=routines.flatMap(r=>{
    const log=R.logFor(state,r,today);
    return subset(r).map(x=>({r,x,log,p:by(state.inventory,x.productId),done:!!log?.done.some(a=>a.id===x.id)}));
  });
  const control=(row,i,body)=>`<button data-act="step" data-id="${h(row.r.id)}" data-step="${h(row.x.id)}" aria-pressed="${row.done}" aria-label="${h(row.x.label+' '+label(row.p))}" ${row.log?.skip?'disabled':''}>${body}</button>`;
  const available=state.inventory.filter(p=>p.quantity&&p.status!=='retired').slice(0,4);
  const display=available.length?available:[{shape:'pump',brand:'CeraVe'},{shape:'cream',brand:'BYOMA'},{shape:'fluid',brand:'La Roche-Posay'}];
  const shelf=rows.length?rows.map((row,i)=>control(row,i,artwork(row.p,row.x.label))).join(''):
    display.map(p=>`<span>${artwork(p)}</span>`).join('');
  const tabs=slots.map(k=>`<button data-act="slot" data-id="${k}" aria-pressed="${slot===k}">${cap(k)}</button>`).join('');
  const checklists=routines.map(r=>{
    const items=rows.filter(row=>row.r===r);
    const skip=R.logFor(state,r,today)?.skip;
    return `<section class="sheet">${routines.length>1?`<h3>${h(r.name)}</h3>`:''}
      ${items.map(row=>control(row,0,`<span><b>${h(row.x.label)}</b><small>${h(label(row.p)||r.name)}${row.p?.quantity===0?' (empty)':''}</small></span><i></i>`)).join('')}
      ${skip?hint('Skipped · '+skip):''}
      <div class="actions">${skip?btn('unskip','Undo skip',r.id):`${items.every(a=>a.done)?'':btn('skip','Skip remaining',r.id)+btn('finish',busy?'Finish essentials':'Finish all',r.id)}${items.some(a=>a.done)?btn('clear','Reset today',r.id):''}`}</div></section>`;
  }).join('');
  const other=todays.find(r=>r.timeOfDay!==slot);
  const hasEssentials=routines.some(r=>r.steps.some(x=>x.essential));
  const alerts=state.inventory.filter(p=>warning(p)||p.low&&p.quantity===1&&p.status!=='retired');
  const demo=!state.routines.length;
  return `<div class="today">
    <div class="tiles"><div class="bottles">${shelf}</div></div>
    <div class="routine">
      <div class="period ${slots.length>2?'three':''}">${tabs}<output aria-live="polite">${rows.length?rows.filter(x=>x.done).length+' of '+rows.length:''}</output></div>
      ${checklists||`<div class="intro"><h2>${demo?'Your first routine':'No '+slot+' steps today'}</h2>
        ${demo?hint('Start with an editable example, or add the products you already use.'):''}
        <div class="actions">${demo?primary('starter','Try a sample day'):other?primary('slot','Show '+other.timeOfDay,other.timeOfDay):''}
        ${btn('routine','Build a routine')+btn('import','Import plan')}</div></div>`}
      ${hasEssentials?btn('busy',busy?'Show all steps':'Busy day · show essentials') : ''}
    </div>
    <aside>${alerts.map(p=>btn('product',h(label(p))+' · '+h(warning(p)||'Running low'),p.id,'signal')).join('')}
      ${state.repurchases.length?btn('shopping',state.repurchases.length+' on your shopping list &rarr;','','signal'):''}
      ${!demo?btn('journal','Make a journal entry')+btn('go','Edit plan','Plan'):''}
    </aside></div>`;
}
function progress(rid,action,id,reason){
  commit(s=>{
    const r=by(s.routines,rid),l=R.logFor(s,r,today,true);
    if(action==='clear'){l.done=[];l.skip='';return}
    if(action==='skip'||action==='unskip'){l.skip=reason||'';return}
    const steps=action==='step'?r.steps.filter(x=>x.id===id):r.steps.filter(x=>!busy||!r.steps.some(y=>y.essential)||x.essential);
    for(const x of steps){
      if(l.done.some(a=>a.id===x.id)){
        if(action==='step')l.done=l.done.filter(a=>a.id!==x.id);
      }else l.done.push({id:x.id,label:x.label,product:label(by(s.inventory,x.productId))});
    }
  });
}
function shelfView(){
  return `${bar('Shelf',primary('product','Add product'))}
    <div class="actions scan">${btn('scan','Scan in','in')+btn('scan','Scan out','out')+btn('scan','Look up','find')}</div>
    <div class="tools"><input type="search" id="search" aria-label="Search products and ingredients" placeholder="Search shelf" value="${h(search)}">
    <select id="filter" aria-label="Filter products"><option value="">All products</option>${options(R.statuses,filter)}</select></div>
    ${state.repurchases.length?block('Shopping list',state.repurchases.map(x=>{
      const p=by(state.inventory,x.productId);
      return `<div class="bar row"><b>${h(label(p||x))}</b><div class="actions">${p?btn('plus','Bought one',p.id):''}${btn('unshop','Remove',x.id)}</div></div>`;
    }).join('')):''}
    <div class="products" id="products">${productRows()}</div>`;
}
function productRows(){
  return state.inventory.filter(p=>(!filter||p.status===filter)&&
    [label(p),p.category,p.barcode,...p.ingredientIds.map(id=>by(state.ingredients,id)?.name)].join(' ').toLowerCase().includes(search.toLowerCase().trim())).map(p=>{
      const opened=p.openedDate?'Opened '+full(p.openedDate):'';
    const text=[p.category,p.size,cap(p.status),opened,due(p)&&!warning(p)?'Use by '+full(due(p)):'',p.quantity>1&&p.openedDate?(p.quantity-1)+' spare':'',p.low?'Running low':''].filter(Boolean);
      return `<article class="product">
        <button class="item" data-act="product" data-id="${h(p.id)}"><span class="photo">${artwork(p)}</span>
        <span><b>${h(label(p))}</b><small>${h(text.join(' · '))}</small><small class="warn">${h(warning(p))}</small></span></button>
        <div class="bar"><div class="quantity">${p.quantity?btn('minus','&minus;',p.id):''}<span>${p.quantity} in stock</span>${btn('plus','+',p.id)}</div>
        ${btn('product','Edit',p.id)}</div>
        <div class="actions">${p.quantity&&!p.openedDate&&p.status!=='retired'?btn('opened','Opened today',p.id):''}
        ${p.quantity&&p.openedDate?btn('low',p.low?'Undo low':'Running low',p.id):''}
        ${state.repurchases.some(x=>x.productId===p.id)?hint('On shopping list'):btn('shop','Buy again',p.id)}</div>
      </article>`;
    }).join('')||hint(state.inventory.length?'No matching products.':'Add a product or scan its barcode to start your shelf.');
}
function stock(id,amount){
  const p=by(state.inventory,id);
  if(!p.quantity&&amount<0)return notice('Already empty.');
  commit(s=>R.stock(s,by(s.inventory,id),p.quantity+amount));
  notice(label(p)+' · '+(p.quantity+amount)+' in stock');
}
function barcode(mode){
  scan(({in:'Scan in',out:'Scan out',find:'Look up'})[mode],value=>{
    const p=state.inventory.find(x=>R.code(x.barcode)===value);
    if(!p&&mode==='out')return notice('No matching product. Stock unchanged.');
    if(!p||mode==='find')return productForm(p?.id,value);
    stock(p.id,mode==='in'?1:-1);
  });
}
async function photo(file){
  check(file.type.startsWith('image/')&&file.size<16000000,'Choose an image smaller than 16 MB.');
  const img=new Image(),url=URL.createObjectURL(file);
  try{
    img.src=url;
    await img.decode();
    const canvas=document.createElement('canvas'),scale=Math.min(1,400/Math.max(img.width,img.height));
    canvas.width=Math.round(img.width*scale);
    canvas.height=Math.round(img.height*scale);
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',0.76);
  }finally{URL.revokeObjectURL(url)}
}
function productForm(id,barcode=''){
  const old=by(state.inventory,id);
  const p=old||{quantity:1,status:'active',barcode,ingredientIds:[]};
  modal(old?'Edit product':'Add product',`
    <div class="fields">${field('Brand','brand',p.brand,'text','required')+field('Product name','name',p.name,'text','required')}
    ${select('Category','category',options(['',...state.categories],p.category))+select('Status','status',options(R.statuses,p.status))}
    <div class="inline">${field('Barcode','barcode',p.barcode,'text','inputmode="numeric"')+btn('read','Scan')}</div>
    ${field('Units in stock','quantity',p.quantity,'number','required min="0" step="1"')+field('Size','size',p.size)}
    ${field('Expiry date','expiryDate',p.expiryDate,'date')+field('Opened on','openedDate',p.openedDate,'date','max="'+today+'"')}
    ${field('Months after opening','paoMonths',p.paoMonths||'','number','min="0" max="1200" step="1"')}
    ${select('Bottle style','shape',options(['auto','pump','cream','fluid','dropper'],p.shape))}</div>
    ${tick('Current bottle running low','low','yes',p.low)}
    <details><summary>Product photo</summary>${p.photo?'<div class="photo">'+artwork(p)+'</div>'+tick('Remove photo','removePhoto','yes',false):''}
    ${field('Choose or take a photo','photo','','file','accept="image/*"')+hint('Stored on this device and included in backups.')}</details>
    <details><summary>Ingredients (${p.ingredientIds.length})</summary>
    <div class="checks">${state.ingredients.map(x=>tick(x.name,'ingredients',x.id,p.ingredientIds.includes(x.id))).join('')}</div>
    ${area('Paste new names, separated by commas or lines','newNames')}</details>
    ${area('Notes','notes',p.notes)}
    ${old?btn('deleteProduct','Delete product',id,'danger'):''}`,'Save product',async(f,form)=>{
      const value=k=>String(f.get(k)||'').trim(),q=+value('quantity'),bc=R.code(value('barcode'));
      check(!bc||!state.inventory.some(x=>x.id!==id&&R.code(x.barcode)===bc),'That barcode is already on your shelf.');
      const file=f.get('photo');
      const image=file?.size?await photo(file):f.has('removePhoto')?'':p.photo||'';
      if(!editor.open||!form.isConnected)return;
      commit(s=>{
        const ids=f.getAll('ingredients');
        for(const n of value('newNames').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean)){
          let x=s.ingredients.find(i=>same(i.name,n));
          if(!x){x={id:uuid(),name:n,overview:'',effects:''};s.ingredients.push(x)}
          ids.push(x.id);
        }
        const item=by(s.inventory,id)||{id:uuid(),quantity:0};
        if(!old)s.inventory.push(item);
        const status=value('status');
        const qty=status==='depleted'&&p.status!=='depleted'?0:q;
        Object.assign(item,{name:value('name'),brand:value('brand'),barcode:bc,category:value('category'),size:value('size'),
          notes:value('notes'),expiryDate:value('expiryDate'),paoMonths:+value('paoMonths'),shape:value('shape'),photo:image,ingredientIds:[...new Set(ids)]});
        R.stock(s,item,qty);
        if(qty){
          item.openedDate=!p.quantity&&p.status==='depleted'&&p.openedDate===value('openedDate')?'':value('openedDate');
          item.status=status==='depleted'?'unopened':status;
          if(item.status==='unopened'&&item.openedDate)item.status='active';
          item.low=f.has('low');
        }
      });
    });
}

const templates=[
  ['Basic AM','morning',['Cleanse','Moisturise','SPF']],
  ['Basic PM','evening',['Cleanse','Moisturise']],
  ['Barrier repair','evening',['Gentle cleanse','Barrier cream']],
  ['Patch test','evening',['Patch test','Record response']]
];
function starter(){
  ask('Try a sample day?','Add three example products and two editable routines for every day. Your existing records stay in place.',()=>{
    commit(s=>{
      const sample=[['CeraVe','Hydrating Cleanser','Cleanser'],['BYOMA','Moisturising Gel-Cream','Moisturiser'],['La Roche-Posay','Anthelios SPF 50+','SPF']];
      const products=sample.map(([brand,name,category])=>{
        let p=s.inventory.find(i=>same(i.name,name)&&same(i.brand,brand));
        if(!p){
          p={id:uuid(),brand,name,category,status:'active',ingredientIds:[],quantity:1,paoMonths:0};
          s.inventory.push(p);
        }
        return p.id;
      });
      for(const [name,timeOfDay,labels] of templates.slice(0,2)){
        s.routines.push({id:uuid(),name,timeOfDay,active:true,days:R.days.slice(),
          steps:labels.map((x,i)=>({id:uuid(),label:i===2?'Protect':x,productId:products[i],essential:i!==1}))});
      }
    });
  },'Add sample day');
}
function week(){
  const mon=offset(chosen,-R.days.indexOf(day(chosen)));
  return R.days.map((_,i)=>offset(mon,i));
}
function planView(){
  const rlist=state.routines.filter(r=>r.days.includes(day(chosen)));
  return `${bar('Plan',primary('routine','New routine'))}
    <div class="actions">${btn('import','Import plan')+btn('prompt','Copy ChatGPT prompt')+btn('templates','Templates')}</div>
    <div class="week">${week().map((d,i)=>`<button data-act="choose" data-id="${d}" aria-pressed="${d===chosen}">${day(d).slice(0,3)}<b>${R.local(d).getDate()}</b></button>`).join('')}</div>
    ${hint('Repeats every week. Select a day to see its routines.')}
    <div class="plan-grid">${R.slots.map(k=>{
      const rows=rlist.filter(r=>r.timeOfDay===k);
      if(!rows.length&&k==='midday')return '';
      return block(cap(k),rows.map(routineRow).join('')||btn('newSlot','+ Add '+k,k));
    }).join('')}</div>
    <details><summary>All routines (${state.routines.length})</summary>${state.routines.map(routineRow).join('')||hint('No routines yet.')}</details>`;
}
function routineRow(r){
  return `<article class="row"><b>${h(r.name)}${r.active?'':' · Paused'}</b>
  ${hint(cap(r.timeOfDay)+' · '+(r.days.length===7?'Daily':r.days.map(d=>d.slice(0,3)).join(', ')))}
  <ol>${r.steps.map(x=>`<li>${h(x.label)}${x.essential?' *':''}${x.productId?hint(label(by(state.inventory,x.productId))||'Product removed'):''}</li>`).join('')}</ol>
  ${r.steps.some(x=>x.essential)?hint('* Busy-day essential'):''}
  <div class="actions">${btn('routine','Edit',r.id)+btn('pause',r.active?'Pause':'Resume',r.id)+btn('deleteRoutine','Delete',r.id,'danger')}</div></article>`;
}
function stepInput(x={}){
  return `<div class="step-input">
    ${field('Step','step',x.label,'text','required')+select('Link a product','link','<option value="">No product</option>'+state.inventory.map(p=>`<option value="${h(p.id)}" ${p.id===x.productId?'selected':''}>${h(label(p))}</option>`).join(''))}
    <div class="bar">${tick('Busy-day essential','essential','yes',x.essential)+btn('removeStep','Remove')}</div></div>`;
}
function routineForm(id,period=slot,draft){
  const original=by(state.routines,id);
  const r=original||draft||{timeOfDay:period,days:view==='Plan'?[day(chosen)]:[...R.days],steps:[{}]};
  modal(original?'Edit routine':'Add routine',`
    ${field('Routine name','name',r.name,'text','required')+select('Time','time',options(R.slots,r.timeOfDay))}
    <div class="checks">${R.days.map(d=>tick(d,'days',d,r.days.includes(d))).join('')}</div>
    <div id="steps">${r.steps.map(stepInput).join('')}</div>
    ${btn('addStep','+ Add step')+tick('Active','active','yes',r.active!==false)}
    ${original?hint('Editing starts a fresh checklist. Previously logged steps stay in Journal.'):''}`,'Save routine',(f,form)=>{
      const steps=[...form.querySelectorAll('.step-input')].map(el=>({id:uuid(),
        label:el.querySelector('[name=step]').value.trim(),productId:el.querySelector('select').value,essential:el.querySelector('[type=checkbox]').checked}));
      const days=f.getAll('days');
      check(days.length&&steps.length,'Choose days and add at least one step.');
      commit(s=>R.replaceRoutine(s,{id:id||uuid(),name:f.get('name').trim(),timeOfDay:f.get('time'),days,steps,active:f.has('active')}));
    });
}
function importer(text=''){
  modal('Import plan',`${hint('Paste one routine or a full week. Each day repeats weekly. Your shelf and journal stay in place.')}
    ${area('Routine text or JSON','plan',text,'required autocapitalize="off" spellcheck="false"')}
    <details><summary>Example format</summary><pre>Routine: Monday AM
Time: morning
Days: Monday
Steps:
- Cleanse
- Moisturise</pre></details>`,'Preview plan',f=>{
      const raw=f.get('plan'),drafts=R.plan(raw,state);
      const updates=drafts.filter(r=>by(state.routines,r.id)).length;
      const preview=R.days.map(d=>{
        const lines=drafts.filter(x=>x.days.includes(d));
        return lines.length?block(d,lines.map(r=>`<div class="row"><b>${cap(r.timeOfDay)} · ${h(r.name)}</b> ${by(state.routines,r.id)?' (update)':''}${hint(r.steps.map(x=>[x.label,label(by(state.inventory,x.productId))].filter(Boolean).join(' · ')).join(' / '))}</div>`).join('')):'';
      }).join('');
      modal('Preview plan',`<b>${drafts.length} routines · ${drafts.length-updates} new · ${updates} updated</b>
        ${hint('Matching names, days and times are updated. Other routines stay scheduled.')}${preview}${btn('revise','Edit paste')}`,'Confirm plan',()=>{
          commit(s=>drafts.forEach(r=>R.replaceRoutine(s,r)),true);
          go('Plan');
          notice('Saved '+drafts.length+' routines');
        });
      editor.querySelector('[data-act=revise]').onclick=()=>importer(raw);
    });
}
const promptText=`Create a repeating weekly skincare plan from our conversation. Return only a JSON object with a routines array. Include 14 routines, one morning and one evening per day, Monday through Sunday. Use unique names and full day names. Use this structure for each routine. Mark the essential steps for a busy day. Leave out product if unknown. Use exact brand and name for products I have shared.
{"routines":[{"name":"Monday AM","days":["Monday"],"timeOfDay":"morning","steps":[{"label":"Cleanse","essential":true,"product":"CeraVe Hydrating Cleanser"}]}]}`;
async function copy(text){
  try{await navigator.clipboard.writeText(text);notice('Copied to clipboard')}
  catch{modal('Copy manually',area('Select and copy','copy',text,'readonly'));editor.querySelector('textarea').select()}
}
function journalForm(id){
  const j=by(state.journal,id)||{date:today};
  modal(id?'Edit entry':'New entry',`
    ${field('Date','date',j.date,'date','required')+field('Skin condition','skinCondition',j.skinCondition)}
    <div class="fields">${['mood','hydration'].map(k=>field(cap(k)+' (1 to 5)',k,j[k],'number','min="1" max="5"')).join('')}
    ${field('Sleep in hours','sleepHours',j.sleepHours,'number','min="0" max="24" step="0.5"')}</div>
    ${area('Notes','notes',j.notes)}${id?btn('deleteJournal','Delete entry',id,'danger'):''}`,'Save entry',f=>commit(s=>{
      const entry={...Object.fromEntries(f),id:id||uuid()};
      if(id)Object.assign(by(s.journal,id),entry);
      else s.journal.unshift(entry);
    }));
}
const logText=l=>[l.name,l.done.map(x=>x.label+(x.product?' ('+x.product+')':'')).join(', '),l.skip?'Skipped remaining steps · '+l.skip:''].filter(Boolean).join(' · ');
const entryText=j=>[j.skinCondition,j.mood&&'Mood '+j.mood+'/5',j.hydration&&'Hydration '+j.hydration+'/5',
  j.sleepHours!==''&&j.sleepHours!=null&&j.sleepHours+'h sleep',j.notes].filter(Boolean).join(' · ');
const logged=l=>l.done.length||l.skip;
function history(){
  const lines=['GlowTrack · last seven days'];
  for(let i=0;i<7;i++){
    const d=offset(today,-i);
    const rows=[...state.log.filter(l=>l.date===d&&logged(l)).map(logText),...state.journal.filter(j=>j.date===d).map(entryText)];
    lines.push(d,...(rows.length?rows:['No entries']));
  }
  lines.push('Active products',...state.inventory.filter(p=>p.status==='active').map(p=>[label(p),p.openedDate,p.paoMonths&&p.paoMonths+' months after opening'].filter(Boolean).join(' · ')),
    'Shopping list',...state.repurchases.map(label));
  return lines.join('\n');
}
function journalView(){
  const entry=state.journal.find(j=>j.date===today);
  const dates=[...new Set([...state.log.filter(logged).map(x=>x.date),...state.journal.map(j=>j.date)])].sort().reverse();
  const recent=state.journal.filter(j=>j.date<=today&&j.date>=offset(today,-29));
  const mean=k=>{
    const a=recent.map(j=>j[k]).filter(v=>v!==''&&v!=null).map(Number);
    return a.length?(a.reduce((t,x)=>t+x,0)/a.length).toFixed(1):'–';
  };
  const counts=new Map();
  for(const j of recent)if(j.skinCondition)counts.set(j.skinCondition,(counts.get(j.skinCondition)||0)+1);
  const common=[...counts].sort((a,b)=>b[1]-a[1])[0];
  return `${bar('Journal',primary('journal','New entry'))}
    <div class="book"><div class="daybook"><b>${R.local(today).getDate()}</b><span>${day(today)}<small>${fmt(today,{month:'long',year:'numeric'})}</small></span></div>
    <h3>How does your skin feel?</h3>
    <div class="actions">${['Clear','Dry','Oily','Sensitive','Breakout'].map(v=>btn('mood',v,v,entry?.skinCondition===v?'selected':'')).join('')}</div>
    ${btn('journal',entry?'Edit today’s entry':'Add a note',entry?.id)}
    <details><summary>Patterns over 30 days</summary>
      ${hint('Average mood '+mean('mood')+'/5 · hydration '+mean('hydration')+'/5 · sleep '+mean('sleepHours')+'h')}
      ${hint(recent.filter(j=>/breakout/i.test(j.skinCondition+' '+j.notes)).length+' breakout entries'+(common?' · Most frequent condition '+common[0]:''))}</details>
    ${btn('history','Copy last 7 days')}
    ${dates.map(d=>block(full(d),state.log.filter(l=>l.date===d&&logged(l)).map(l=>`<p class="ink">${h(logText(l))}</p>`).join('')+
      state.journal.filter(j=>j.date===d).map(j=>btn('journal',h(entryText(j)||'Edit entry'),j.id,'line')).join(''))).join('')||hint('Your completed steps and notes will appear here.')}</div>`;
}
function library(kind,id){
  const ingredient=kind==='ingredients';
  const original=ingredient?by(state.ingredients,id):null;
  const item=ingredient?'ingredient':'category';
  modal((id?'Edit ':'Add ')+item,field('Name','name',original?.name||(!ingredient?id:''),'text','required')+
    (ingredient?area('Overview','overview',original?.overview)+area('What it does','effects',original?.effects):'')+
    (id?btn(ingredient?'deleteIngredient':'deleteCategory','Delete '+item,id,'danger'):''),
    'Save '+item,f=>{
      const name=f.get('name').trim();
      check(name&&!state[kind].some(i=>(i.id||i)!==id&&same(i.name||i,name)),'Enter a unique name.');
      commit(s=>{
        if(ingredient){
          const data={...Object.fromEntries(f),name,id:id||uuid()};
          if(id)Object.assign(by(s.ingredients,id),data);
          else s.ingredients.push(data);
        }else if(id){
          s.categories[s.categories.indexOf(id)]=name;
          for(const p of s.inventory)if(p.category===id)p.category=name;
        }else s.categories.push(name);
      });
    });
}
function moreView(){
  return `<h2>More</h2>
    ${block('Data &amp; backups',`${hint('Saved in this browser on this device. Keep a separate export before changing devices.')}
    ${hint(state.settings.lastBackupAt?'Last export started '+full(state.settings.lastBackupAt):'No export recorded yet.')}
    <div class="actions">${primary('export','Export JSON')+btn('history','Copy last 7 days')+btn('restore','Restore backup')+btn('recover','Recovery copies')}</div>
    ${hint('For a ChatGPT routine, use Plan → Import plan.') }`)}
    <details><summary>Categories (${state.categories.length})</summary>
      ${btn('categories','Add category')}
      ${[...state.categories].sort().map(c=>btn('categories',h(c)+' · '+state.inventory.filter(p=>p.category===c).length,c,'line')).join('')}</details>
    <details><summary>Ingredients (${state.ingredients.length})</summary>
      ${btn('ingredients','Add ingredient')}
      ${[...state.ingredients].sort((a,b)=>a.name.localeCompare(b.name)).map(i=>btn('ingredients',`<span><b>${h(i.name)}</b> · ${state.inventory.filter(p=>p.ingredientIds.includes(i.id)).length} linked${hint([i.overview,i.effects].filter(Boolean).join(' · '))}</span>`,i.id,'line')).join('')}</details>
    <details><summary>Manage data</summary>${hint('Reset keeps a recovery copy on this device. You can permanently clear saved copies separately.')}
      ${btn('reset','Reset current data','','danger')+btn('purge','Erase recovery copies','','danger')}</details>
    ${hint('GlowTrack 2.0 · Bathroom Shelf') }`;
}
function download(json,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  a.download='glowtrack-'+name+'-'+today+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function restoreForm(){
  modal('Restore backup',hint('Choose one complete JSON file or paste one backup. Preview it before replacing any data.')+
    field('JSON file','file','','file','accept=".json,application/json"')+
    area('Paste JSON backup','raw','','spellcheck="false" autocapitalize="off"'),'Preview backup',async(f,form)=>{
      const file=f.get('file');
      check(!file?.size||!f.get('raw').trim(),'Choose either file or text.');
      check((file?.size||f.get('raw').length)<=12000000,'This backup is too large.');
      const text=file?.size?await file.text():f.get('raw');
      if(form.isConnected&&editor.open)previewRestore(text);
    });
}
function previewRestore(raw){
  const candidate=R.decode(R.parse(raw));
  const counts=s=>`${s.inventory.length} products, ${s.routines.length} routines, ${s.journal.length} journal entries, ${s.log.filter(logged).length} routine logs, ${s.ingredients.length} ingredients`;
  ask('Replace current records?',`This device has ${counts(state)}. The backup has ${counts(candidate)}. Replacing saves the current records as your recovery copy, overwriting the previous recovery copy.`,()=>{
    db.save(candidate,true);
    state=candidate;
    editor.close();
    go('Today');
    notice('Backup restored');
  },'Replace current records');
}
function recover(){
  const saved=[R.RECOVERY,...R.LEGACY].map((key,i)=>localStorage.getItem(key)?`<section><b>${['Before last replacement','Original v8 data','Earlier data'][i]}</b><div class="actions">${btn('download','Export',key)+btn('recoverOne','Preview',key)}</div></section>`:'').join('');
  modal('Recovery copies',saved||hint('No earlier copies on this device.'));
}

const actions={
  go, close:()=>editor.close(),starter,
  slot:k=>{slot=k;busy=false;render()},
  busy:()=>{busy=!busy;render()},
  step:(rid,b)=>progress(rid,'step',b.dataset.step),
  finish:id=>progress(id,'finish'),
  clear:id=>ask('Reset today?','This clears today’s ticks and skip note for this routine.',()=>progress(id,'clear'),'Reset'),
  skip:id=>modal('Skip remaining steps',field('Reason (optional)','reason','','text','placeholder="Travel, tired, skin sensitive..."'),'Skip',f=>progress(id,'skip',null,f.get('reason').trim()||'Skipped')),
  unskip:id=>progress(id,'unskip'),
  shopping:()=>{search=filter='';go('Shelf')},
  product:id=>productForm(id),
  scan:barcode,
  read:()=>scan('Product barcode',code=>{editor.querySelector('[name=barcode]').value=code}),
  plus:id=>stock(id,1),minus:id=>stock(id,-1),
  opened:id=>commit(s=>{const p=by(s.inventory,id);p.openedDate=today;p.status='active'}),
  low:id=>commit(s=>{const p=by(s.inventory,id);p.low=!p.low}),
  shop:id=>commit(s=>R.shop(s,by(s.inventory,id))),
  unshop:id=>commit(s=>s.repurchases=s.repurchases.filter(x=>x.id!==id)),
  deleteProduct:id=>remove('inventory',id),
  choose:id=>{chosen=id;render()},
  routine:id=>routineForm(id),
  newSlot:period=>routineForm('',period),
  addStep:()=>{
    $('#steps').insertAdjacentHTML('beforeend',stepInput());
    $('#steps').lastElementChild.querySelector('input').focus();
  },
  removeStep:(_,b)=>b.closest('.step-input').remove(),
  pause:id=>commit(s=>{const r=by(s.routines,id);r.active=!r.active}),
  deleteRoutine:id=>remove('routines',id),
  templates:()=>modal('Templates',templates.map(([name],i)=>btn('template',name,i,'line')).join('')),
  template:i=>{
    const [name,timeOfDay,labels]=templates[i];
    routineForm('',timeOfDay,{name,timeOfDay,days:R.days,steps:labels.map(label=>({label}))});
  },
  import:()=>importer(),prompt:()=>copy(promptText),
  journal:journalForm,deleteJournal:id=>remove('journal',id),
  mood:skinCondition=>commit(s=>{
    const entry=s.journal.find(j=>j.date===today);
    if(entry)entry.skinCondition=skinCondition;
    else s.journal.unshift({id:uuid(),date:today,skinCondition,notes:''});
  }),
  categories:id=>library('categories',id),ingredients:id=>library('ingredients',id),
  deleteCategory:id=>remove('categories',id),deleteIngredient:id=>remove('ingredients',id),
  history:()=>copy(history()),
  export:()=>{
    download(JSON.stringify(state,null,2),'backup');
    commit(s=>s.settings.lastBackupAt=today);
  },
  download:key=>download(localStorage.getItem(key),'recovery'),
  recover,recoverOne:key=>previewRestore(localStorage.getItem(key)),restore:restoreForm,
  reset:()=>ask('Reset current data?','This replaces your current data with an empty shelf and overwrites the recovery copy. Export first if you want a separate backup.',()=>{
    const next=R.empty();
    db.save(next,true);
    state=next;
    search=filter='';
    go('Today');
  },'Reset data'),
  purge:()=>ask('Permanently erase recovery copies?','This deletes original v8 records and recovery copies from this browser. Your current GlowTrack 2.0 data stays.',()=>{
    for(const key of [R.RECOVERY,...R.LEGACY])localStorage.removeItem(key);
    editor.close();
    notice('Recovery copies removed');
  },'Erase copies')
};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(!b)return;
  try{
    if(today!==date()&&state){editor.close();refresh();notice('It’s a new day. Check today’s plan.');return}
    const pos=$('.bottles')?.scrollLeft;
    const fn=actions[b.dataset.act];
    if(fn)fn(b.dataset.id,b);
    if(pos&&$('.bottles'))$('.bottles').scrollLeft=pos;
  }catch(err){error(err)}
});
main.addEventListener('input',e=>{
  if(e.target.id==='search'){search=e.target.value;$('#products').innerHTML=productRows()}
});
main.addEventListener('change',e=>{
  if(e.target.id==='filter'){filter=e.target.value;$('#products').innerHTML=productRows()}
});
try{
  db=R.store(localStorage);
  state=db.state;
  render();
}catch(e){
  main.innerHTML=`<h2>Couldn’t open your records</h2>${hint('Your saved records have been left in place. Export them for recovery before making any changes.')}
    ${hint(e.message)}${[R.KEY,...R.LEGACY,R.RECOVERY].map(k=>{
      try{return localStorage.getItem(k)?btn('download','Export '+h(k),k,'line'):''}catch{return ''}
    }).join('')}`;
}
setInterval(refresh,60000);
window.addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
if(location.protocol!=='file:'&&'serviceWorker' in navigator){
  navigator.serviceWorker.register('./service-worker.js').catch(()=>notice('Offline storage unavailable'));
}
})();
