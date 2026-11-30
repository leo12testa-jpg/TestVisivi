export const classificationTypes=Object.freeze({
 professional:'Sportivo professionista', amateur:'Sportivo dilettante', youth:'Sportivo settore giovanile',
 private:'Cliente privato non sportivo', research:'Ricerca e sperimentazione', unclassified:'Da classificare'
});
const sporting=new Set(['professional','amateur','youth']);
const fields=['type','discipline','organizationId','team','category','role','ageBand','competitionLevel'];
const ageBands=['unspecified','youth','adult'];
const competitionLevels=['unspecified','recreational','amateur','professional'];
export const classificationAgeBands=Object.freeze(ageBands);
export const classificationCompetitionLevels=Object.freeze(competitionLevels);
export const isSportingType=type=>sporting.has(type);
const key=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
function label(value,required=false){
 if(typeof value!=='string'||value.length>120||/[\u0000-\u001f\u007f]/.test(value))throw Error('Testo non valido');
 const clean=value.normalize('NFC').trim().replace(/\s+/g,' ');
 if(required&&!clean)throw Error('Campo obbligatorio');
 return clean;
}
export function normalizeClassification(input){
 if(!input||Object.getPrototypeOf(input)!==Object.prototype||Object.keys(input).some(field=>!fields.includes(field))||
    !Object.hasOwn(classificationTypes,input.type))throw Error('Tipologia non valida');
 const {type}=input;
 const ageBand=input.ageBand??'unspecified';
 const competitionLevel=input.competitionLevel??'unspecified';
 if(!ageBands.includes(ageBand)||!competitionLevels.includes(competitionLevel))throw Error('Fascia o livello non valido');
 if(!isSportingType(type))return {type,ageBand,competitionLevel:'unspecified',discipline:'',organizationId:null,team:'',category:'',role:''};
 const organizationId=input.organizationId??null;
 if(organizationId!==null&&!key(organizationId))throw Error('Società non valida');
 const team=label(input.team??'');
 if(organizationId===null&&team)throw Error('Una squadra richiede una società');
 return {type,ageBand,competitionLevel,discipline:label(input.discipline??'',true),organizationId,team,
   category:label(input.category??''),role:label(input.role??'')};
}
export const unclassified=()=>normalizeClassification({type:'unclassified'});
export const foldClassification=value=>value.normalize('NFKD').replace(/\p{M}/gu,'').trim().toLocaleLowerCase('it');

export function organizationName(value){return label(value,true)}
export function classificationFolderPath(row){
 const path=[row.type];
 if(!row.discipline)return path;
 path.push(row.discipline,row.independent?'@independent':row.organizationId);
 if(row.team||row.category)path.push(row.team||null);
 if(row.category)path.push(row.category);
 return path;
}
export function classifyLibrary({profiles,organizations,groups=[],search='',filters={}}){
 if(!Array.isArray(profiles)||!Array.isArray(organizations)||!Array.isArray(groups))throw Error('Libreria non valida');
 const clubs=new Map(organizations.map(club=>[club.id,organizationName(club.name)]));
 if(clubs.size!==organizations.length||[...clubs.keys()].some(id=>!key(id)))throw Error('Società non valide');
 const seen=new Set(),groupMap=new Map();
 for(const group of groups){
  if(!key(group.id)||groupMap.has(group.id)||!Array.isArray(group.profileIds)||group.profileIds.some(id=>!key(id)))
   throw Error('Gruppo non valido');
  groupMap.set(group.id,new Set(group.profileIds));
 }
 const needle=foldClassification(label(search)),rows=[];
 for(const profile of profiles){
  if(!key(profile.id)||seen.has(profile.id))throw Error('Profilo ambiguo');
  seen.add(profile.id);
  const current=profile.classification?normalizeClassification(profile.classification):unclassified();
  const organization=current.organizationId===null?'':clubs.get(current.organizationId);
  const independent=isSportingType(current.type)&&current.organizationId===null;
  const row={id:profile.id,name:label(profile.name,true),...current,organization:organization??'',independent};
  if(filters.group&&!groupMap.get(filters.group)?.has(row.id))continue;
  if(Object.entries(filters).some(([field,value])=>field!=='group'&&value!==undefined&&value!==''&&row[field]!==value))continue;
  if(needle&&![row.name,classificationTypes[row.type],row.organization,row.discipline,row.team,row.category,row.role,independent?'Indipendente':'']
   .map(foldClassification).some(value=>value.includes(needle)))continue;
  rows.push(row);
 }
 const buckets=new Map();
 for(const row of rows){
  const path=classificationFolderPath(row);
  for(let depth=1;depth<=path.length;depth++){
   const prefix=path.slice(0,depth);
   const identity=JSON.stringify(prefix);
   const bucket=buckets.get(identity);
   if(bucket)bucket.count++;
   else buckets.set(identity,{path:prefix,count:1});
  }
 }
 return {total:rows.length,rows,buckets:[...buckets.values()]};
}
