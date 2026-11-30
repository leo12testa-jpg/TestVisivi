import {classificationTypes,classifyLibrary,classificationFolderPath} from './visionlab-classification.mjs';

export function mountClassificationLibrary(root,{authorizedSnapshot,openAuthorizedProfile}){
 if(authorizedSnapshot?.serverVerified!==true||authorizedSnapshot.complete!==true||typeof openAuthorizedProfile!=='function')
  throw Error('Libreria autorizzata non disponibile');
 const {profiles,organizations,groups=[]}=authorizedSnapshot;
 const all=classifyLibrary({profiles,organizations,groups});
 const doc=root.ownerDocument;
 const element=(tag,text)=>{
  const node=doc.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
 };
 const search=element('input');search.type='search';search.maxLength=120;
 const mode=element('select');
 for(const [value,label] of [['folders','Cartelle'],['list','Elenco']]){
  const option=element('option',label);option.value=value;mode.append(option);
 }
 const count=element('p');count.setAttribute('role','status');
 const output=element('div');
 const fields=[
  ['type','Tipologia',Object.entries(classificationTypes)],
  ['discipline','Disciplina',[...new Set(all.rows.map(row=>row.discipline).filter(Boolean))].map(value=>[value,value])],
  ['organizationId','Società',organizations.map(club=>[club.id,club.name])],
  ['team','Squadra',[...new Set(all.rows.map(row=>row.team).filter(Boolean))].map(value=>[value,value])],
  ['category','Categoria',[...new Set(all.rows.map(row=>row.category).filter(Boolean))].map(value=>[value,value])],
  ['group','Gruppo',groups.map(group=>[group.id,group.name])]
 ];
 function label(text,control){
  const wrapper=element('label',text+' ');wrapper.append(control);return wrapper;
 }
 const filterNodes=new Map();
 root.replaceChildren(label('Cerca nella libreria',search),label('Vista',mode));
 for(const [field,title,options] of fields){
  const select=element('select');
  for(const [value,text] of [['','Tutti'],...options]){
   const option=element('option',text);option.value=value;select.append(option);
  }
  filterNodes.set(field,select);
  root.append(label(title,select));
 }
 root.append(count,output);
 let disposed=false;
 function render(){
  if(disposed)return;
  const filters=Object.fromEntries([...filterNodes].map(([field,node])=>[field,node.value]));
  const model=classifyLibrary({profiles,organizations,groups,search:search.value,filters});
  count.textContent=model.total+' profili';
  output.replaceChildren();
  const byPath=new Map([['[]',output]]);
  if(mode.value==='folders'){
   const labels=new Map(organizations.map(club=>[club.id,club.name]));
   for(const {path,count} of model.buckets){
    const level=path.length-1;
    const last=path[level];
    const caption=level===0?classificationTypes[last]:level===2&&last==='@independent'?'Indipendenti':
     level===2?labels.get(last)??'Società non disponibile':last??'Senza squadra';
    const folder=element('details');folder.append(element('summary',caption+' ('+count+')'));
    byPath.get(JSON.stringify(path.slice(0,-1))).append(folder);
    byPath.set(JSON.stringify(path),folder);
   }
  }
  for(const row of model.rows){
   const button=element('button',row.name);
   button.type='button';
   button.onclick=()=>{if(!disposed&&button.isConnected)return openAuthorizedProfile(row.id)};
   const key=JSON.stringify(classificationFolderPath(row));
   (byPath.get(key)??output).append(button);
  }
 }
 for(const control of [search,mode,...filterNodes.values()])control.addEventListener(control===search?'input':'change',render);
 render();
 return {dispose(){disposed=true;root.replaceChildren()}};
}
