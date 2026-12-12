import {normalizeResult,canonicalJSON} from './neurovision-testvisivi-contract.mjs';
import {deviceLabel,normalizeDevice} from './neurovision-device.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export const ARCHIVE_PAGE_SIZE=100,MAX_ARCHIVE_DOCUMENTS=5000;
// Server-confirmed pages ordered by document id; any page failure or overflow rejects the whole read (no partial archive).
export async function readServerPages(query,verify,{pageSize=ARCHIVE_PAGE_SIZE,max=MAX_ARCHIVE_DOCUMENTS}={}){
 const docs=[];let cursor=null;
 for(;;){
  let page=query.orderBy('__name__').limit(pageSize);if(cursor)page=page.startAfter(cursor);
  const snap=await page.get({source:'server'});verify(snap);
  if(!Array.isArray(snap.docs)||snap.docs.length>pageSize||snap.docs.length!==snap.size)throw Error('Lettura non confermata');
  docs.push(...snap.docs);
  if(docs.length>max)throw Error('Archivio oltre il limite di lettura: nessun risultato parziale mostrato');
  if(snap.docs.length<pageSize)return docs;
  cursor=snap.docs[snap.docs.length-1];
 }
}
export function buildVisionLabArchive(documents,athleteId){
 if(!id(athleteId)||!Array.isArray(documents)||documents.length>MAX_ARCHIVE_DOCUMENTS)throw Error('Archivio incompleto');
 const seen=new Set(),rows=[];
 for(const d of documents){
  if(!d||d.schema!=='nv.sync-event.v1'||d.atletaId!==athleteId||!id(d.sourceOwnerId)||!id(d.sourceAthleteId)||!id(d.aggregateId)||!Number.isSafeInteger(d.revision)||d.revision<1)throw Error('Proiezione non valida');
  const key=JSON.stringify([d.sourceOwnerId,d.kind,d.aggregateId]);if(seen.has(key))throw Error('Proiezione duplicata');seen.add(key);
  if(['profile','training_plan'].includes(d.kind))continue;
  if(d.kind!=='session'||!['completed','voided'].includes(d.payload?.state))throw Error('Sessione non valida');
  const r=d.payload.result;if(!r||r.source!=='neurovision'||r.sessionId!==d.aggregateId)throw Error('Risultato non valido');
  const {source,metrics,...raw}=r,{accuracyPercent,...otherMetrics}=metrics??{};
  const normalized=normalizeResult({...raw,metrics:otherMetrics});
  if(canonicalJSON(r)!==canonicalJSON(normalized))throw Error('Risultato incoerente');
  const device=d.payload.device==null?null:normalizeDevice(d.payload.device);
  if(d.payload.state==='voided')continue;
  rows.push({sessionId:r.sessionId,exerciseId:r.exerciseId,mode:r.mode,completedAt:r.completedAt,protocolVersion:r.protocolVersion,
   protocolKey:canonicalJSON([r.exerciseId,r.protocolVersion,r.protocolHash]),deviceKey:canonicalJSON(device),
   accuracy:normalized.metrics.accuracyPercent,medianMs:normalized.metrics.medianCorrectMs,scored:r.trials.scored,
   correct:r.trials.correct,device:deviceLabel(device),timing:device?.timingCheck==='physical_verified'?'Verifica temporale documentata':'Temporizzazione non verificata'});
 }
 return rows.sort((a,b)=>b.completedAt.localeCompare(a.completedAt)||a.sessionId.localeCompare(b.sessionId));
}
export function filterVisionLabArchive(rows,{mode='',protocolKey='',deviceKey='',from='',through=''}={}){
 return rows.filter(row=>{
  const date=row.completedAt.slice(0,10);
  return (!mode||row.mode===mode)&&(!protocolKey||row.protocolKey===protocolKey)&&(!deviceKey||row.deviceKey===deviceKey)&&
    (!from||date>=from)&&(!through||date<=through);
 });
}
export function createVisionLabArchiveReader({db,auth}){
 if(!db||!auth)throw Error('Archivio non disponibile');
 return async function load(athleteId){
  const uid=auth.currentUser?.uid;if(!id(uid)||!id(athleteId))throw Error('Accesso non disponibile');
  const verify=s=>{if(auth.currentUser?.uid!==uid||!s.metadata||s.metadata.fromCache||s.metadata.hasPendingWrites)throw Error('Lettura non confermata');};
  const root=db.collection('users').doc(uid),person=await root.collection('atleti').doc(athleteId).get({source:'server'});verify(person);if(!person.exists)throw Error('Persona non disponibile');
  const rows=await readServerPages(root.collection('neurovisionCurrent').where('atletaId','==',athleteId),verify);
  return buildVisionLabArchive(rows.map(d=>d.data()),athleteId);
 };
}
