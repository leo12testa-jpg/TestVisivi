import {createVisionLabArchiveReader} from './visionlab-session-archive.mjs';
const athleteId=new URL(location.href).searchParams.get('id');
const anchor=document.getElementById('nome-atleta')?.closest('section');
if(anchor&&athleteId&&window.firebase){
 const section=document.createElement('section'),title=document.createElement('h2'),description=document.createElement('p'),refresh=document.createElement('button'),status=document.createElement('p'),body=document.createElement('div');
 section.className='recent-section';section.hidden=true;title.textContent='Vision Lab — sessioni cloud';description.className='meta';description.textContent='Risultati sperimentali trasferiti da Vision Lab, separati dallo storico JET. Non sono una valutazione clinica né un confronto tra dispositivi.';refresh.type='button';refresh.className='secondary';refresh.textContent='Aggiorna risultati';status.setAttribute('role','status');section.append(title,description,refresh,status,body);anchor.after(section);
 const auth=firebase.auth(),load=createVisionLabArchiveReader({auth,db:firebase.firestore()});let generation=0;
 function clear(){generation++;body.replaceChildren();status.textContent='';}
 async function render(uid){
  clear();const token=generation;status.textContent='Caricamento risultati cloud…';refresh.disabled=true;
  const current=()=>token===generation&&auth.currentUser?.uid===uid;
  try{
   const rows=await load(athleteId);if(!current())return;status.textContent=rows.length?`${rows.length} sessioni trasferite`:'Nessuna sessione Vision Lab trasferita per questo profilo.';
   const fmt=new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short'});
   for(const row of rows){const card=document.createElement('article'),head=document.createElement('strong'),meta=document.createElement('p'),metrics=document.createElement('p'),device=document.createElement('p');card.className='stat-card';head.textContent=(row.mode==='test'?'Test':'Training')+' · '+row.exerciseId;meta.className='meta';meta.textContent=fmt.format(new Date(row.completedAt))+' · '+row.protocolVersion;metrics.textContent=`Corrette: ${row.correct}/${row.scored} · Accuratezza: ${row.accuracy===null?'—':row.accuracy+'%'} · Mediana RT: ${row.medianMs===null?'—':row.medianMs+' ms'}`;device.className='meta';device.textContent=row.device+' · '+row.timing;card.append(head,meta,metrics,device);body.append(card);}
  }catch{if(current()){body.replaceChildren();status.textContent='Archivio Vision Lab non disponibile o non autorizzato.';}}
  finally{if(current())refresh.disabled=false;}
 }
 auth.onAuthStateChanged(user=>{clear();section.hidden=!user;refresh.onclick=user?()=>void render(user.uid):null;if(user)void render(user.uid);});
 addEventListener('pagehide',clear);
 addEventListener('pageshow',event=>{if(event.persisted&&auth.currentUser)void render(auth.currentUser.uid);});
}
