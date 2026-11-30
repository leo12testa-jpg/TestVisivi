import {mountClassificationLibrary} from './visionlab-library-view.mjs';

const roster=document.getElementById('lista-atleti');
const section=document.createElement('section');
const heading=document.createElement('h2');
const refresh=document.createElement('button');
const status=document.createElement('p');
const body=document.createElement('div');
heading.textContent='Libreria Vision Lab';
refresh.type='button';refresh.textContent='Aggiorna libreria';
status.setAttribute('role','status');
section.hidden=true;
section.append(heading,refresh,status,body);
roster.before(section);
let generation=0,panel;
function reset(){
 generation++;
 panel?.dispose();panel=null;
 status.textContent='';
}
async function load(user){
 reset();const request=generation;
 status.textContent='Caricamento libreria…';
 const root=firebase.firestore().collection('users').doc(user.uid);
 try{
  const [persons,metadata]=await Promise.all([
   root.collection('atleti').limit(5001).get({source:'server'}),
   root.collection('visionLabClassifications').limit(5001).get({source:'server'})
  ]);
  const current=()=>request===generation&&firebase.auth().currentUser?.uid===user.uid;
  if(!current())return;
  if([persons,metadata].some(snapshot=>snapshot.size>5000||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites))
   throw Error('Libreria incompleta');
  const byId=new Map(metadata.docs.map(item=>[item.id,item.data()]));
  const clubs=new Map();
  const profiles=persons.docs.map(person=>{
   const {nome,cognome}=person.data();
   const record=byId.get(person.id);
   const classification=record?.classification;
   if(classification?.organizationId&&typeof record.organizationLabel==='string')
    clubs.set(classification.organizationId,{id:classification.organizationId,name:record.organizationLabel});
   const name=[nome,cognome].filter(value=>typeof value==='string').join(' ').trim()||'Profilo senza nome';
   return {id:person.id,name,classification};
  });
  panel=mountClassificationLibrary(body,{
   authorizedSnapshot:{serverVerified:true,complete:true,profiles,organizations:[...clubs.values()]},
   async openAuthorizedProfile(id){
    try{
     const fresh=await root.collection('atleti').doc(id).get({source:'server'});
     if(current()&&fresh.exists&&!fresh.metadata.fromCache)
      location.assign('./atleta.html?id='+encodeURIComponent(id));
    }catch{if(current())status.textContent='Profilo non disponibile.';}
   }
  });
  status.textContent='';
 }catch{
  if(request===generation)status.textContent='Classificazione Vision Lab non disponibile.';
 }
}
firebase.auth().onAuthStateChanged(user=>{
 reset();section.hidden=!user;
 refresh.onclick=user?()=>void load(user):null;
 if(user)void load(user);
});
