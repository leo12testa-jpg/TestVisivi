import {createVisionLabArchiveReader,filterVisionLabArchive} from './visionlab-session-archive.mjs';
const athleteId=new URL(location.href).searchParams.get('id');
const anchor=document.getElementById('nome-atleta')?.closest('section');
if(anchor&&athleteId&&window.firebase){
 const section=document.createElement('section'),title=document.createElement('h2'),description=document.createElement('p'),refresh=document.createElement('button'),status=document.createElement('p'),body=document.createElement('div');
 section.className='recent-section';section.hidden=true;title.textContent='Vision Lab — sessioni cloud';description.className='meta';description.textContent='Risultati sperimentali trasferiti da Vision Lab, separati dallo storico JET. Non sono una valutazione clinica né un confronto tra dispositivi.';refresh.type='button';refresh.className='secondary';refresh.textContent='Aggiorna risultati';status.setAttribute('role','status');section.append(title,description,refresh,status,body);anchor.after(section);
 const auth=firebase.auth(),load=createVisionLabArchiveReader({auth,db:firebase.firestore()});let generation=0;
 const modes={test:'Test',training:'Training',retest:'Retest'};
 const fmt=new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short'});
 function clear(){generation++;body.replaceChildren();status.textContent='';}
 function showResults(rows){
  const filters=document.createElement('fieldset'),results=document.createElement('div');
  const legend=document.createElement('legend');legend.textContent='Filtra sessioni';filters.append(legend);
  function field(text,input){
   const label=document.createElement('label');label.append(text+' ',input);filters.append(label);return input;
  }
  function select(text,options){
   const node=field(text,document.createElement('select'));
   for(const [key,label] of [['','Tutti'],...options]){
    const option=document.createElement('option');option.value=key;option.textContent=label;node.append(option);
   }
   return node;
  }
  function date(text){const node=field(text,document.createElement('input'));node.type='date';return node;}
  const protocols=new Map(rows.map(row=>[row.protocolKey,`${row.exerciseId} · ${row.protocolVersion} · ${JSON.parse(row.protocolKey)[2].slice(0,8)}`]));
  const devices=new Map(rows.map(row=>[row.deviceKey,row.device]));
  const usedLabels=new Map();
  for(const [key,label] of devices){
   const count=(usedLabels.get(label)??0)+1;usedLabels.set(label,count);
   if(count>1)devices.set(key,`${label} (${count})`);
  }
  const presentModes=new Set(rows.map(row=>row.mode));
  const mode=select('Modalità',Object.entries(modes).filter(([key])=>presentModes.has(key)));
  const protocol=select('Protocollo',protocols);
  const device=select('Dispositivo e calibrazione',devices);
  const from=date('Dal (UTC)'),through=date('Al (UTC)');
  function draw(){
   const matching=filterVisionLabArchive(rows,{mode:mode.value,protocolKey:protocol.value,deviceKey:device.value,from:from.value,through:through.value});
   status.textContent=rows.length?`${matching.length} di ${rows.length} sessioni trasferite`:'Nessuna sessione Vision Lab trasferita per questo profilo.';
   results.replaceChildren();
   for(const row of matching){
    const card=document.createElement('article'),head=document.createElement('strong');
    const meta=document.createElement('p'),metrics=document.createElement('p'),conditions=document.createElement('p');
    card.className='stat-card';head.textContent=modes[row.mode]+' · '+row.exerciseId;
    meta.className='meta';meta.textContent=fmt.format(new Date(row.completedAt))+' · '+row.protocolVersion;
    metrics.textContent=`Corrette: ${row.correct}/${row.scored} · Accuratezza: ${row.accuracy===null?'—':row.accuracy+'%'} · Mediana RT: ${row.medianMs===null?'—':row.medianMs+' ms'}`;
    conditions.className='meta';conditions.textContent=devices.get(row.deviceKey)+' · '+row.timing;
    card.append(head,meta,metrics,conditions);results.append(card);
   }
  }
  filters.addEventListener('change',draw);body.replaceChildren(filters,results);draw();
 }
 async function render(uid){
  clear();const token=generation;status.textContent='Caricamento risultati cloud…';refresh.disabled=true;
  const current=()=>token===generation&&auth.currentUser?.uid===uid;
  try{
   const rows=await load(athleteId);if(current())showResults(rows);
  }catch{if(current()){body.replaceChildren();status.textContent='Archivio Vision Lab non disponibile o non autorizzato.';}}
  finally{if(current())refresh.disabled=false;}
 }
 auth.onAuthStateChanged(user=>{clear();section.hidden=!user;refresh.onclick=user?()=>void render(user.uid):null;if(user)void render(user.uid);});
 addEventListener('pagehide',clear);
 addEventListener('pageshow',event=>{if(event.persisted&&auth.currentUser)void render(auth.currentUser.uid);});
}
