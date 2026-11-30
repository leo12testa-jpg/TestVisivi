function requireRecord(v,label){if(!v||typeof v!=='object'||Array.isArray(v)||Object.getPrototypeOf(v)!==Object.prototype)throw Error(label+' non valido');return v}

function exact(v,keys,label){requireRecord(v,label);if(Object.keys(v).some(k=>!keys.includes(k)))throw Error(label+': campo non consentito');return v}

function identifier(v,label){if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v))throw Error(label+' non valido');return v}

function integer(v,min,max,label){if(!Number.isSafeInteger(v)||v<min||v>max)throw Error(label+' non valido');return v}

function finite(v,min,max,label){if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error(label+' non valido');return v}

function instant(v){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)throw Error('timestamp UTC non valido');return v}

function canonicalJSON(v){if(Array.isArray(v))return '['+v.map(canonicalJSON).join(',')+']';if(v!==null&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonicalJSON(v[k])).join(',')+'}';return JSON.stringify(v)}

function normalizeResult(raw){
 exact(raw,['schema','sessionId','exerciseId','mode','completedAt','protocolVersion','protocolHash','validation','trials','metrics'],'risultato');
 if(raw.schema!=='nv.result.v1')throw Error('schema non supportato');
 const sessionId=identifier(raw.sessionId,'sessione'),exerciseId=identifier(raw.exerciseId,'esercizio'),protocolVersion=identifier(raw.protocolVersion,'versione protocollo');
 if(!['test','training'].includes(raw.mode)||raw.validation!=='experimental')throw Error('modalita o validazione non supportata');
 if(typeof raw.protocolHash!=='string'||!/^[a-f0-9]{64}$/.test(raw.protocolHash))throw Error('hash protocollo non valido');
 const t=exact(raw.trials,['completed','scored','correct','timeouts'],'prove');
 const completed=integer(t.completed,1,10000,'completate'),scored=integer(t.scored,0,completed,'valutabili'),correct=integer(t.correct,0,scored,'corrette'),timeouts=integer(t.timeouts,0,scored-correct,'timeout');
 const m=exact(raw.metrics,['medianCorrectMs','jndDegrees','pseDegrees','finalDeltaDegrees'],'metriche');
 const nullable=(v,min,max,key)=>v===null||v===undefined?null:finite(v,min,max,key);
 const medianCorrectMs=nullable(m.medianCorrectMs,0,600000,'mediana RT'),jndDegrees=nullable(m.jndDegrees,0.000001,180,'JND'),pseDegrees=nullable(m.pseDegrees,-180,180,'PSE'),finalDeltaDegrees=nullable(m.finalDeltaDegrees,0,180,'delta finale');
 if((medianCorrectMs!==null&&!correct)||(raw.mode==='training'&&(jndDegrees!==null||pseDegrees!==null))||(raw.mode==='test'&&finalDeltaDegrees!==null))throw Error('metrica incompatibile con modalita o prove');
 return {schema:'nv.result.v1',source:'neurovision',sessionId,exerciseId,mode:raw.mode,completedAt:instant(raw.completedAt),protocolVersion,protocolHash:raw.protocolHash,validation:'experimental',trials:{completed,scored,correct,timeouts},metrics:{accuracyPercent:scored?Math.round(correct/scored*10000)/100:null,medianCorrectMs,jndDegrees,pseDegrees,finalDeltaDegrees}};
}

function prepareTransfer(raw,context,link){
 // context and link MUST be resolved by trusted authenticated adapters, never from uploaded JSON.
 exact(context,['sourceOwnerId','sourceAthleteId','targetOwnerId'],'contesto');
 exact(link,['sourceOwnerId','sourceAthleteId','targetOwnerId','targetAthleteId','status'],'collegamento');
 for(const k of ['sourceOwnerId','sourceAthleteId','targetOwnerId'])if(identifier(context[k],k)!==identifier(link[k],k))throw Error('collegamento non autorizzato');
 if(link.status!=='active')throw Error('collegamento non attivo');
 const result=normalizeResult(raw),athleteId=identifier(link.targetAthleteId,'atleta TestVisivi');
 // Length prefixes avoid collisions when IDs themselves contain underscores.
 const key='nv_'+context.sourceOwnerId.length+'_'+context.sourceOwnerId+'_'+result.sessionId;
 return {ownerId:context.targetOwnerId,documentId:key,athleteId,document:{...result,atletaId:athleteId,sourceOwnerId:context.sourceOwnerId,sourceAthleteId:context.sourceAthleteId}};
}

async function transferResult(raw,context,link,adapter){
 const p=prepareTransfer(raw,context,link);
 // Adapter is responsible for a single transaction with ownership + active-link checks and existing athlete check.
 // Contract: createOrCompare must be atomic, create-only, and must never overwrite a conflicting result.
 if(!adapter||typeof adapter.createOrCompare!=='function')throw Error('adapter mancante');
 const status=await adapter.createOrCompare(p);
 if(!['created','already_exists'].includes(status))throw Error('trasferimento non confermato');
 return {status,documentId:p.documentId};
}

function fromSequential(raw,meta){
 requireRecord(raw,'sessione SEQ-01');exact(meta,['sessionId','protocolVersion','protocolHash'],'metadati');
 if(!raw.config||raw.config.source!=='10.1371/journal.pone.0289590'||!Array.isArray(raw.rows)||!['test','train'].includes(raw.config.mode)||raw.rows.some(r=>!r||typeof r.practice!=='boolean'))throw Error('sessione SEQ-01 incompleta');
 const test=raw.config.mode==='test',rows=raw.rows.filter(r=>!r.practice);
 if(test&&(raw.rows.length!==165||raw.rows.filter(r=>r.practice).length!==55||rows.length!==110))throw Error('numero prove SEQ-01 non valido');
 if(!test&&(rows.length!==raw.config.count||raw.rows.length!==rows.length||rows.length<10||rows.length>200))throw Error('training incompleto');
 let correct=0,scored=0,times=[];
 for(const r of rows){if(!Array.isArray(r.angles)||r.angles.length!==2||!r.angles.every(a=>Number.isFinite(a)&&a>=30&&a<=60)||![1,2].includes(r.choice)||typeof r.variableFirst!=='boolean'||!Number.isFinite(r.delta)||r.angles[r.variableFirst?0:1]!==45+r.delta||r.angles[r.variableFirst?1:0]!==45)throw Error('prova SEQ-01 incoerente');
 const expected=r.angles[0]===r.angles[1]?null:r.angles[0]>r.angles[1]?1:2;
 if(r.correct!==(expected===null?null:expected===r.choice))throw Error('scoring SEQ-01 incoerente');
 if(expected!==null){scored++;if(expected===r.choice){correct++;times.push(finite(r.rtMs,0,600000,'RT'))}}
 }
 times.sort((a,b)=>a-b);let mid=Math.floor(times.length/2),med=times.length?(times.length%2?times[mid]:(times[mid-1]+times[mid])/2):null;
 if(test)for(let d=-15;d<=15;d+=3)if(rows.filter(r=>r.delta===d).length!==10)throw Error('distribuzione SEQ-01 non bilanciata');
 return {schema:'nv.result.v1',...meta,exerciseId:'gabor-sequential',mode:test?'test':'training',completedAt:instant(raw.completed),validation:'experimental',trials:{completed:rows.length,scored,correct,timeouts:0},metrics:{medianCorrectMs:med,jndDegrees:test&&raw.model?raw.model.jnd:null,pseDegrees:test&&raw.model?raw.model.mu:null,finalDeltaDegrees:null}};
}

export {canonicalJSON,normalizeResult,prepareTransfer,transferResult,fromSequential};
