// VMT-AD01 (DRAFT, sperimentale) — lettore separato dall'archivio binario. Nessuna accuratezza, trend o confronto.
import {readServerPages} from './visionlab-session-archive.mjs';
import {buildAngularHistory} from './visionlab-angular-contract.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function createVisionLabAngularReader({db,auth}){
 if(!db||!auth)throw Error('Archivio non disponibile');
 return async function load(athleteId){
  const uid=auth.currentUser?.uid;if(!id(uid)||!id(athleteId))throw Error('Accesso non disponibile');
  const verify=s=>{if(auth.currentUser?.uid!==uid||!s.metadata||s.metadata.fromCache||s.metadata.hasPendingWrites)throw Error('Lettura non confermata');};
  const root=db.collection('users').doc(uid),person=await root.collection('atleti').doc(athleteId).get({source:'server'});verify(person);if(!person.exists)throw Error('Persona non disponibile');
  const docs=await readServerPages(root.collection('visionlabAngularCurrent').where('atletaId','==',athleteId),verify);
  return buildAngularHistory({athleteId,documents:docs.map(d=>d.data())});
 };
}
