// M6-DELIVERY-002: VMT-AD01 reader — separate from the binary archive, original metrics and nulls, paginated server reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createVisionLabAngularReader} from '../js/visionlab-angular-archive.mjs';
import {buildAngularHistory,validateAngularEvent} from '../js/visionlab-angular-contract.mjs';
const phase=(total,valid,hand,cursor)=>({total,valid,invalid:total-valid,medianHandErrorDeg:valid?hand:null,medianInitialErrorDeg:valid?hand:null,medianAbsoluteCursorErrorDeg:valid?cursor:null,medianMovementMs:valid?312.5:null});
const metrics={schema:'vl.visuomotor-angular.v1',physicalTimingVerified:false,comparisonAllowed:false,scoredTrials:128,validTrials:126,invalidTrials:2,
 phases:{baseline:phase(24,24,0.25,1.5),adaptation:phase(80,78,-10.125,19.75),aftereffect:phase(24,24,-4.5,null)}};
const device={schema:'nv.device.v2',profileId:'station-a',revision:1,category:'pc',input:'mouse',diagonalInches:15.6,screenWidthCssPx:1536,screenHeightCssPx:960,
 viewportWidthPx:1536,viewportHeightPx:960,pixelRatio:1.25,zoom:1,distanceCm:60,orientation:'landscape',cardCssPxPerMm:3.78,timingCheck:'unverified'};
const sid=i=>'vl_19_cliente-sintetico-a_'+i.toString(16).padStart(32,'0');
const event=(i,when=`2026-12-${String(1+i%28).padStart(2,'0')}T10:00:00.000Z`)=>({schema:'nv.angular-sync-event.v1',sourceOwnerId:'owner',sourceAthleteId:'cliente-sintetico-a',atletaId:'athlete',kind:'angular_session',aggregateId:sid(i),revision:1,occurredAt:when,
 payload:{state:'completed',reasonCode:null,device,result:{schema:'nv.angular-result.v1',source:'neurovision',sessionId:sid(i),exerciseId:'VMT-AD01',slotId:'visuomotor',mode:'test',validation:'experimental',
  protocolVersion:'vmt-ad01-synthetic',protocolHash:'b'.repeat(64),completedAt:when,metrics}}});

test('contract copy is byte-identical to VisionLab when the sibling worktree is present',t=>{
 const peer=process.env.VISIONLAB_ANGULAR_CONTRACT;if(!peer)return t.skip('VISIONLAB_ANGULAR_CONTRACT not set');
 assert.equal(readFileSync(new URL('../js/visionlab-angular-contract.mjs',import.meta.url),'utf8'),readFileSync(peer,'utf8'));
});
test('history keeps original values and nulls, isolates invalid items, never mixes binary events',()=>{
 const binary={...event(9),schema:'nv.sync-event.v1',kind:'session'};
 const h=buildAngularHistory({athleteId:'athlete',documents:[event(1),event(2),{...event(3),atletaId:'other'},binary,{...event(4),payload:{...event(4).payload,result:{...event(4).payload.result,metrics:{...metrics,accuracy:90}}}}]});
 assert.deepEqual([h.sessions.length,h.unreadable,h.voided],[2,3,0]);
 assert.equal(h.sessions[0].phases.find(p=>p.name==='aftereffect').medianAbsoluteCursorErrorDeg,null);
 assert.equal(h.sessions[0].phases.find(p=>p.name==='adaptation').medianHandErrorDeg,-10.125);
 assert.doesNotMatch(JSON.stringify(h),/accuracy|trend|percent/i);
 assert.throws(()=>validateAngularEvent({...event(1),revision:2,payload:{...event(1).payload,state:'voided',reasonCode:'not-approved'}}));
});
test('reader pages visionlabAngularCurrent from the server only and rejects partial archives',async()=>{
 const docs=Array.from({length:230},(_,i)=>({id:'d'+String(i).padStart(4,'0'),data:()=>event(i)}));
 const meta={fromCache:false,hasPendingWrites:false},auth={currentUser:{uid:'owner-uid'}},pages=[],collections=[];
 const q={s:0,n:0,where(f,o,v){assert.deepEqual([f,o,v],['atletaId','==','athlete']);return q},orderBy(f){assert.equal(f,'__name__');return q},limit(n){q.n=n;return q},
  startAfter(c){q.s=docs.indexOf(c)+1;return q},async get(o){assert.equal(o.source,'server');const d=docs.slice(q.s,q.s+q.n);pages.push(d.length);q.s=0;return {size:d.length,docs:d,metadata:meta}}};
 const root={collection:n=>{collections.push(n);return n==='atleti'?{doc:()=>({get:async()=>({exists:true,metadata:meta})})}:q}};
 const load=createVisionLabAngularReader({auth,db:{collection:()=>({doc:()=>root})}});
 const h=await load('athlete');
 assert.deepEqual([h.sessions.length,pages],[230,[100,100,30]]);assert.deepEqual(collections,['atleti','visionlabAngularCurrent']);
 meta.fromCache=true;await assert.rejects(load('athlete'),/non confermata/);
});
test('section is opt-in, wired after the binary archive and precached',()=>{
 const page=readFileSync(new URL('../js/visionlab-angular-archive-page.mjs',import.meta.url),'utf8');
 assert.match(page,/window\.TESTVISIVI_VISIONLAB_ANGULAR===true/);assert.match(page,/Sperimentale · non confrontabile/);
 assert.doesNotMatch(page,/Chart|accuracy|Accuratezza/);
 const html=readFileSync(new URL('../atleta.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 assert.ok(html.indexOf('visionlab-session-archive-page.mjs')<html.indexOf('visionlab-angular-archive-page.mjs'));
 for(const f of ['visionlab-angular-contract.mjs','visionlab-angular-archive.mjs','visionlab-angular-archive-page.mjs'])assert.match(sw,new RegExp(f.replace('.','\\.')));
});
