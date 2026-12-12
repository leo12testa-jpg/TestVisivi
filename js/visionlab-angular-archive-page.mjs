// Sezione VMT-AD01 separata, disattivata di default: si attiva solo con window.TESTVISIVI_VISIONLAB_ANGULAR===true.
// Valori originali (null -> "—", valore completo nel title); nessuna valutazione clinica.
import {createVisionLabAngularReader} from './visionlab-angular-archive.mjs';
import {deviceLabel} from './neurovision-device.mjs';
const athleteId=new URL(location.href).searchParams.get('id');
const anchor=document.getElementById('nome-atleta')?.closest('section');
if(window.TESTVISIVI_VISIONLAB_ANGULAR===true&&anchor&&athleteId&&window.firebase){
 const section=document.createElement('section'),title=document.createElement('h2'),note=document.createElement('p'),refresh=document.createElement('button'),status=document.createElement('p'),body=document.createElement('div');
 section.className='recent-section';section.hidden=true;title.textContent='Vision Lab — adattamento visuomotorio (VMT-AD01)';
 note.className='meta';note.textContent='Sperimentale · non confrontabile. Protocollo in revisione (DRAFT): valori trasferiti senza interpretazione, trend o confronti.';
 refresh.type='button';refresh.className='secondary';refresh.textContent='Aggiorna risultati';status.setAttribute('role','status');
 section.append(title,note,refresh,status,body);anchor.after(section);
 const auth=firebase.auth(),load=createVisionLabAngularReader({auth,db:firebase.firestore()});let generation=0;
 const fmt=new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short'});
 const phaseNames={baseline:'Baseline',adaptation:'Adattamento',aftereffect:'Post-effetto'};
 const columns=[['valid','Valide'],['invalid','Non valide'],['medianHandErrorDeg','Errore mano (°)'],['medianInitialErrorDeg','Errore iniziale (°)'],['medianAbsoluteCursorErrorDeg','Errore cursore assoluto (°)'],['medianMovementMs','Movimento (ms)']];
 function cell(tag,value){const node=document.createElement(tag);node.textContent=value===null||value===undefined?'—':String(value);if(value!==null&&value!==undefined)node.title=String(value);return node;}
 function clear(){generation++;body.replaceChildren();status.textContent='';}
 function show({sessions,voided,unreadable}){
  body.replaceChildren();
  status.textContent=(sessions.length?sessions.length+' sessioni trasferite':'Nessuna sessione VMT-AD01 trasferita per questo profilo.')+
   (unreadable?' · '+unreadable+' elementi non leggibili esclusi':'')+(voided?' · '+voided+' annullate':'');
  for(const s of sessions){
   const card=document.createElement('article'),head=document.createElement('strong'),meta=document.createElement('p'),table=document.createElement('table'),scroll=document.createElement('div');
   // Block card + existing .table-scroll wrapper: on narrow screens the 7 columns scroll instead of being clipped.
   card.className='vl-angular-session';head.textContent='Test · VMT-AD01';meta.className='meta';scroll.className='table-scroll';
   meta.textContent=fmt.format(new Date(s.completedAt))+' · '+s.protocolVersion+' · '+deviceLabel(s.device)+' · prove valide '+s.validTrials+'/'+s.scoredTrials;
   const header=document.createElement('tr');header.append(cell('th','Fase'),...columns.map(([,label])=>cell('th',label)));
   const rows=s.phases.map(p=>{const tr=document.createElement('tr');tr.append(cell('th',phaseNames[p.name]),...columns.map(([key])=>cell('td',p[key])));return tr;});
   table.append(header,...rows);scroll.append(table);card.append(head,meta,scroll);body.append(card);
  }
 }
 async function render(uid){
  clear();const token=generation;status.textContent='Caricamento…';refresh.disabled=true;
  const current=()=>token===generation&&auth.currentUser?.uid===uid;
  try{const history=await load(athleteId);if(current())show(history);}
  catch{if(current()){body.replaceChildren();status.textContent='Archivio VMT-AD01 non disponibile o non autorizzato.';}}
  finally{if(current())refresh.disabled=false;}
 }
 auth.onAuthStateChanged(user=>{clear();section.hidden=!user;refresh.onclick=user?()=>void render(user.uid):null;if(user)void render(user.uid);});
 addEventListener('pagehide',clear);
 addEventListener('pageshow',event=>{if(event.persisted&&auth.currentUser)void render(auth.currentUser.uid);});
}
