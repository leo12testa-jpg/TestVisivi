// M6-DELIVERY-002 phase A: archive compatibility with nv.device.v2, null devices and paginated reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildVisionLabArchive,readServerPages,createVisionLabArchiveReader} from '../js/visionlab-session-archive.mjs';
import {normalizeDevice,deviceLabel} from '../js/neurovision-device.mjs';
const when='2026-12-11T10:00:00.000Z';
const v2={schema:'nv.device.v2',profileId:'station-a',revision:1,category:'pc',input:'mouse',diagonalInches:15.6,screenWidthCssPx:1536,screenHeightCssPx:960,
 viewportWidthPx:1536,viewportHeightPx:960,pixelRatio:1.25,zoom:1,distanceCm:60,orientation:'landscape',cardCssPxPerMm:3.78,timingCheck:'unverified'};
const session=(id,device)=>({schema:'nv.sync-event.v1',sourceOwnerId:'owner',sourceAthleteId:'cliente-sintetico-a',atletaId:'athlete',kind:'session',aggregateId:id,revision:1,occurredAt:when,
 payload:{state:'completed',reasonCode:null,device,result:{schema:'nv.result.v1',source:'neurovision',sessionId:id,exerciseId:'MEM-01',mode:'test',completedAt:when,protocolVersion:'synthetic',
  protocolHash:'a'.repeat(64),validation:'experimental',trials:{completed:20,scored:20,correct:15,timeouts:1},metrics:{accuracyPercent:75,medianCorrectMs:null,jndDegrees:null,pseDegrees:null,finalDeltaDegrees:null}}}});
test('M3-M5 events with nv.device.v2 and legacy events without device are readable',()=>{
 assert.equal(normalizeDevice(v2).schema,'nv.device.v2');assert.match(deviceLabel(v2),/Computer 15.6″ · Mouse/);
 const rows=buildVisionLabArchive([session('s1',v2),session('s2',null)],'athlete');
 assert.equal(rows.length,2);assert.equal(rows.find(r=>r.sessionId==='s2').device,'Dispositivo non documentato');
 assert.equal(rows.find(r=>r.sessionId==='s1').accuracy,75);
 assert.throws(()=>buildVisionLabArchive([session('s3',{...v2,model:'x'})],'athlete'));
});
test('reader paginates past the former 500-document limit without partial results',async()=>{
 const docs=Array.from({length:620},(_,i)=>({id:'n'+String(i).padStart(4,'0'),data:()=>session('s'+i,v2)}));
 const meta={fromCache:false,hasPendingWrites:false},auth={currentUser:{uid:'owner-uid'}};
 const pages=[];
 const q={s:0,n:0,where(f,o,v){assert.deepEqual([f,o,v],['atletaId','==','athlete']);return q},orderBy(f){assert.equal(f,'__name__');return q},limit(n){q.n=n;return q},
  startAfter(c){q.s=docs.indexOf(c)+1;return q},async get(o){assert.equal(o.source,'server');const d=docs.slice(q.s,q.s+q.n);pages.push(d.length);q.s=0;return {size:d.length,docs:d,metadata:meta}}};
 const root={collection:n=>n==='atleti'?{doc:()=>({get:async()=>({exists:true,metadata:meta})})}:q};
 const load=createVisionLabArchiveReader({auth,db:{collection:()=>({doc:()=>root})}});
 assert.equal((await load('athlete')).length,620);assert.deepEqual(pages,[100,100,100,100,100,100,20]);
 await assert.rejects(readServerPages(q,()=>{},{max:300}),/nessun risultato parziale/);
});
