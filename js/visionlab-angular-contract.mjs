// M6-DELIVERY: shared VMT-AD01 angular delivery contract. Byte-identical copy in TestVisivi js/.
// Pure: no I/O, no authorization. Angular metrics travel verbatim: never correct/accuracy/percent.
import {normalizeDevice} from './neurovision-device.mjs';
import {canonicalJSON} from './neurovision-testvisivi-contract.mjs';

export const ANGULAR_EVENT_SCHEMA='nv.angular-sync-event.v1',ANGULAR_RESULT_SCHEMA='nv.angular-result.v1',
 ANGULAR_METRICS_SCHEMA='vl.visuomotor-angular.v1',ANGULAR_KIND='angular_session',
 ANGULAR_VOID_REASONS=Object.freeze(['operator_correction','invalid_measurement','duplicate']);
const PHASES=Object.freeze({baseline:24,adaptation:80,aftereffect:24});
const PHASE_FIELDS=['total','valid','invalid','medianHandErrorDeg','medianInitialErrorDeg','medianAbsoluteCursorErrorDeg','medianMovementMs'];
const RESULT_KEYS=['schema','source','sessionId','exerciseId','slotId','mode','validation','protocolVersion','protocolHash','completedAt','metrics'];
const EVENT_KEYS=['schema','sourceOwnerId','sourceAthleteId','atletaId','kind','aggregateId','revision','occurredAt','payload'];
const bad=reason=>{throw Object.assign(Error('Invalid angular delivery: '+reason),{code:'invalid'});};
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v,keys,what)=>{if(!plain(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))bad(what);return v;};
const id=(v,what)=>{if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v))bad(what);return v;};
const iso=(v,what)=>{if(typeof v!=='string'||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)bad(what);return v;};
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const count=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;

// Same structural rules as cloud/visionlab-m6-metrics.mjs validateM6Metrics (parity is tested in VisionLab).
export function validateAngularMetrics(m){
 exact(m,['schema','physicalTimingVerified','comparisonAllowed','scoredTrials','validTrials','invalidTrials','phases'],'metrics keys');
 if(m.schema!==ANGULAR_METRICS_SCHEMA||m.physicalTimingVerified!==false||m.comparisonAllowed!==false||m.scoredTrials!==128||
    !count(m.validTrials,128)||!count(m.invalidTrials,128)||m.validTrials+m.invalidTrials!==128||m.validTrials===0)bad('metrics totals');
 exact(m.phases,Object.keys(PHASES),'phase keys');
 let valid=0;
 for(const [name,total] of Object.entries(PHASES)){
  const p=exact(m.phases[name],PHASE_FIELDS,'phase fields');
  if(p.total!==total||!count(p.valid,total)||p.invalid!==total-p.valid)bad('phase counts');
  valid+=p.valid;
  for(const key of ['medianHandErrorDeg','medianInitialErrorDeg','medianMovementMs']){
   const v=p[key];
   if(p.valid===0?v!==null:!finite(v,...(key==='medianMovementMs'?[40,3000]:[-180,180])))bad('phase median');
  }
  if(name==='aftereffect'||p.valid===0){if(p.medianAbsoluteCursorErrorDeg!==null)bad('cursor error null');}
  else if(!finite(p.medianAbsoluteCursorErrorDeg,0,180))bad('cursor error');
 }
 if(valid!==m.validTrials)bad('valid sum');
 return JSON.parse(JSON.stringify(m));
}
export function validateAngularResult(r){
 exact(r,RESULT_KEYS,'result keys');
 if(r.schema!==ANGULAR_RESULT_SCHEMA||r.source!=='neurovision'||r.exerciseId!=='VMT-AD01'||r.slotId!=='visuomotor'||r.mode!=='test'||
    r.validation!=='experimental'||typeof r.protocolHash!=='string'||!/^[a-f0-9]{64}$/.test(r.protocolHash))bad('result identity');
 id(r.sessionId,'sessionId');id(r.protocolVersion,'protocolVersion');iso(r.completedAt,'completedAt');
 const metrics=validateAngularMetrics(r.metrics);
 if(canonicalJSON(metrics)!==canonicalJSON(r.metrics))bad('metrics not canonical');
 return {...r,metrics};
}
export function validateAngularDevice(d){
 let n;try{n=normalizeDevice(d);}catch{bad('device');}
 if(n.schema!=='nv.device.v2'||n.input!=='mouse'||n.timingCheck!=='unverified'||canonicalJSON(n)!==canonicalJSON(d))bad('device constraints');
 return n;
}
export const angularAggregateKey=(sourceOwnerId,sessionId)=>'nv_'+id(sourceOwnerId,'owner').length+'_'+sourceOwnerId+'_'+ANGULAR_KIND+'_'+id(sessionId,'session');

// Validates one stored/sent envelope. Voided revisions are recognised but no producer emits them (policy pending).
export function validateAngularEvent(d){
 exact(d,EVENT_KEYS,'event keys');
 if(d.schema!==ANGULAR_EVENT_SCHEMA||d.kind!==ANGULAR_KIND)bad('event schema');
 for(const k of ['sourceOwnerId','sourceAthleteId','atletaId','aggregateId'])id(d[k],k);
 if(!Number.isSafeInteger(d.revision)||d.revision<1||d.revision>1000000)bad('revision');
 iso(d.occurredAt,'occurredAt');
 const p=exact(d.payload,['state','reasonCode','result','device'],'payload keys');
 if(p.state==='completed'){if(p.reasonCode!==null)bad('completed reason');}
 else if(p.state!=='voided'||d.revision<2||!ANGULAR_VOID_REASONS.includes(p.reasonCode))bad('state');
 const result=validateAngularResult(p.result),device=validateAngularDevice(p.device);
 if(result.sessionId!==d.aggregateId||result.completedAt>d.occurredAt)bad('session coherence');
 return {...d,payload:{...p,result,device}};
}
// Same {ownerId,eventId,aggregateKey,document} shape as neurovision-sync-events makeSyncEvent.
export function makeAngularSyncEvent(raw,context,link){
 exact(raw,['kind','aggregateId','revision','occurredAt','payload'],'raw keys');
 exact(context,['sourceOwnerId','sourceAthleteId','targetOwnerId'],'context keys');
 exact(link,['sourceOwnerId','sourceAthleteId','targetOwnerId','targetAthleteId','status'],'link keys');
 for(const k of ['sourceOwnerId','sourceAthleteId','targetOwnerId'])if(id(context[k],k)!==id(link[k],k))bad('link mismatch');
 if(link.status!=='active')bad('link inactive');
 const document=validateAngularEvent({schema:ANGULAR_EVENT_SCHEMA,sourceOwnerId:context.sourceOwnerId,sourceAthleteId:context.sourceAthleteId,
  atletaId:id(link.targetAthleteId,'atletaId'),...raw});
 if(document.revision===1&&document.payload.state!=='completed')bad('initial revision');
 const aggregateKey=angularAggregateKey(document.sourceOwnerId,document.aggregateId);
 return {ownerId:context.targetOwnerId,eventId:aggregateKey+'_'+document.revision,aggregateKey,document};
}

// Presentation model for one TestVisivi athlete: invalid items are isolated and counted, never fatal.
export function buildAngularHistory({athleteId,documents}){
 id(athleteId,'athleteId');
 if(!Array.isArray(documents))bad('documents');
 const byKey=new Map();let unreadable=0;
 for(const raw of documents){
  let d;
  try{d=validateAngularEvent(raw);if(d.atletaId!==athleteId)bad('athlete');}catch{unreadable++;continue;}
  const key=angularAggregateKey(d.sourceOwnerId,d.aggregateId),prior=byKey.get(key);
  if(prior&&canonicalJSON(prior)!==canonicalJSON(d)){byKey.delete(key);unreadable+=2;continue;}
  byKey.set(key,d);
 }
 let voided=0;const sessions=[];
 for(const d of byKey.values()){
  if(d.payload.state==='voided'){voided++;continue;}
  const {result,device}=d.payload,m=result.metrics;
  sessions.push({sessionId:result.sessionId,completedAt:result.completedAt,protocolVersion:result.protocolVersion,
   protocolHash:result.protocolHash,device,scoredTrials:m.scoredTrials,validTrials:m.validTrials,invalidTrials:m.invalidTrials,
   phases:Object.keys(PHASES).map(name=>({name,...m.phases[name]}))});
 }
 sessions.sort((a,b)=>b.completedAt.localeCompare(a.completedAt)||a.sessionId.localeCompare(b.sessionId));
 return {sessions,voided,unreadable};
}
