import type { MyFile, SortField, FileListRequestParams, FileSearchRequestParams } from '@/api/types/file';

export type FileKind = 'folder' | 'video' | 'image' | 'audio' | 'document' | 'archive' | 'app' | 'book' | 'other';
export interface FileFilter {
  kinds: FileKind[];
  minSize: number | null;
  maxSize: number | null;
  sizeUnit: 'MB' | 'GB';
  include: string;
  exclude: string;
  suffixes: string;
  qualities: number[];
  minMinutes: number | null;
  maxMinutes: number | null;
  uploadedFrom: string;
  uploadedTo: string;
  modifiedFrom: string;
  modifiedTo: string;
  star: 'all' | 'yes' | 'no';
  label: string;
  recursive: boolean;
  keepFolders: boolean;
  preferOfficial: boolean;
  officialLabelId:string;
  officialDateFrom:string;
  officialDateTo:string;
}
export const emptyFilter = (): FileFilter => ({
  kinds: [], minSize: null, maxSize: null, sizeUnit: 'GB', include: '', exclude: '',
  suffixes: '', qualities: [], minMinutes: null, maxMinutes: null,
  uploadedFrom: '', uploadedTo: '', modifiedFrom: '', modifiedTo: '',
  star: 'all', label: '', recursive: false, keepFolders: false, preferOfficial: true, officialLabelId:'', officialDateFrom:'', officialDateTo:'',
});
export function normalizeFilter(raw: Partial<FileFilter> | null | undefined): FileFilter {
  const d=emptyFilter(),r=raw||{};
  const validKinds=new Set<FileKind>(['folder','video','image','audio','document','archive','app','book','other']);
  const numeric=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;};
  const str=(v:unknown)=>typeof v==='string'?v:'';
  return {...d,kinds:Array.isArray(r.kinds)?r.kinds.filter(k=>validKinds.has(k)):[],qualities:Array.isArray(r.qualities)?r.qualities.map(Number).filter(n=>[1,2,3,4,5,100].includes(n)):[],minSize:numeric(r.minSize),maxSize:numeric(r.maxSize),minMinutes:numeric(r.minMinutes),maxMinutes:numeric(r.maxMinutes),sizeUnit:r.sizeUnit==='MB'?'MB':'GB',include:str(r.include),exclude:str(r.exclude),suffixes:str(r.suffixes),uploadedFrom:str(r.uploadedFrom),uploadedTo:str(r.uploadedTo),modifiedFrom:str(r.modifiedFrom),modifiedTo:str(r.modifiedTo),label:str(r.label),star:r.star==='yes'||r.star==='no'?r.star:'all',recursive:r.recursive===true,keepFolders:r.keepFolders===true,preferOfficial:r.preferOfficial!==false,officialLabelId:str(r.officialLabelId).trim(),officialDateFrom:str(r.officialDateFrom),officialDateTo:str(r.officialDateTo)};
}
export const kindOptions: { label: string; value: FileKind }[] = [
  {label:'文件夹',value:'folder'}, {label:'视频',value:'video'}, {label:'图片',value:'image'},
  {label:'音乐',value:'audio'}, {label:'文档',value:'document'}, {label:'压缩包',value:'archive'},
  {label:'应用',value:'app'}, {label:'书籍',value:'book'}, {label:'其他',value:'other'},
];
const groups: Partial<Record<FileKind, string[]>> = {
  video: 'mp4 mkv avi mov webm flv wmv rmvb m4v ts mpg mpeg 3gp m2ts vob'.split(' '),
  image: 'jpg jpeg png gif svg webp bmp tiff ico heic avif raw'.split(' '),
  audio: 'mp3 wav flac ogg aac wma ape m4a opus'.split(' '),
  document: 'pdf doc docx xls xlsx ppt pptx txt md csv rtf odt ods odp'.split(' '),
  archive: 'zip rar 7z tar gz bz2 xz zst iso tgz'.split(' '),
  app: 'exe msi apk ipa dmg deb rpm appimage'.split(' '),
  book: 'epub mobi azw azw3 djvu fb2'.split(' '),
};
const words = (s: string) => s.toLowerCase().split(/[\s,，;；]+/).filter(Boolean);
const extension = (f: MyFile) => {const name=String(f.fn||'');return String((name.includes('.')?name.split('.').pop():'') || f.ico || '').toLowerCase().replace(/^\./,'');};
export function fileKind(f: MyFile): FileKind {
  if (String(f.fc) === '0') return 'folder';
  if (Number(f.isv) === 1) return 'video';
  const ext = extension(f);
  for (const [kind, exts] of Object.entries(groups)) {
    if (exts.includes(ext)) return kind as FileKind;
  }
  return 'other';
}
export function activeFilterCount(f: FileFilter): number {
  return [f.kinds.length, f.minSize !== null || f.maxSize !== null,
    f.include.trim(), f.exclude.trim(), f.suffixes.trim(), f.qualities.length,
    f.minMinutes !== null || f.maxMinutes !== null, f.uploadedFrom || f.uploadedTo,
    f.modifiedFrom || f.modifiedTo, f.star !== 'all', f.label.trim(), f.recursive, f.officialLabelId, f.officialDateFrom||f.officialDateTo].filter(Boolean).length;
}
export function filterSummary(f: FileFilter): string[] {
  return [
    f.kinds.length ? kindOptions.filter(k => f.kinds.includes(k.value)).map(k=>k.label).join(' / ') : '',
    f.minSize !== null || f.maxSize !== null ? `大小：${f.minSize ?? '不限'} – ${f.maxSize ?? '不限'} ${f.sizeUnit}` : '',
    f.include && '包含：'+f.include, f.exclude && '排除：'+f.exclude,
    f.suffixes && '后缀：'+f.suffixes,
    f.qualities.length ? '画质：'+f.qualities.map(v=>(({1:'标清',2:'高清',3:'超清',4:'1080P',5:'4K',100:'原画'} as Record<number,string>)[v] || v)).join(' / ') : '',
    f.minMinutes !== null || f.maxMinutes !== null ? `时长：${f.minMinutes ?? '不限'} – ${f.maxMinutes ?? '不限'} 分钟` : '',
    (f.uploadedFrom || f.uploadedTo) && '上传：'+(f.uploadedFrom || '不限')+' – '+(f.uploadedTo || '不限'),
    (f.modifiedFrom || f.modifiedTo) && '修改：'+(f.modifiedFrom || '不限')+' – '+(f.modifiedTo || '不限'),
    f.star !== 'all' && (f.star === 'yes' ? '已星标' : '未星标'), f.label && '标签：'+f.label,
    f.recursive && '包含子文件夹',
    f.officialLabelId && '官方标签 ID：'+f.officialLabelId,
    (f.officialDateFrom||f.officialDateTo)&&'官方搜索日期：'+(f.officialDateFrom||'不限')+' – '+(f.officialDateTo||'不限'),
  ].filter((x): x is string => typeof x === 'string' && !!x);
}
function inRange(value: number | null, min: number | null, max: number | null) {
  return (min === null && max === null) || (value !== null && Number.isFinite(value) &&
    (min === null || value >= min) && (max === null || value <= max));
}
function dateRange(raw: number, from: string, to: string) {
  if (!from && !to) return true;
  const n = Number(raw);
  const t = Number.isFinite(n)&&n>0?(n<1e12?n*1000:n):Date.parse(String(raw));
  if(!Number.isFinite(t))return false;
  const start = from ? new Date(from+'T00:00:00').getTime() : -Infinity;
  const end = to ? new Date(to+'T00:00:00') : null;
  if (end) end.setDate(end.getDate()+1);
  return t >= start && (!end || t < end.getTime());
}
export function matchesFile(file: MyFile, f: FileFilter): boolean {
  const kind = fileKind(file);
  const name = String(file.fn||'').toLowerCase();
  const factor = f.sizeUnit === 'GB' ? 1024**3 : 1024**2;
  const size = kind === 'folder' || file.fs == null || String(file.fs).trim()==='' ? null : Number(file.fs)/factor;
  const duration = Number(file.play_long);
  if (f.kinds.length && !f.kinds.includes(kind)) return false;
  if (!inRange(size, f.minSize, f.maxSize)) return false;
  if (!words(f.include).every(w=>name.includes(w)) || words(f.exclude).some(w=>name.includes(w))) return false;
  const suffixes = words(f.suffixes).map(w=>w.replace(/^\./,''));
  if (suffixes.length && (kind === 'folder' || !suffixes.includes(extension(file)))) return false;
  if (f.qualities.length && (kind !== 'video' || ![Number(file.def),Number(file.def2)].some(v=>f.qualities.includes(v)))) return false;
  if (!inRange((kind === 'video' || kind === 'audio') && duration > 0 ? duration/60 : null, f.minMinutes, f.maxMinutes)) return false;
  if (!dateRange(file.uppt, f.uploadedFrom, f.uploadedTo) || !dateRange(file.upt || file.uet, f.modifiedFrom, f.modifiedTo)) return false;
  if (f.star !== 'all' && String(file.ism) !== (f.star === 'yes' ? '1' : '0')) return false;
  if (f.label.trim() && !(Array.isArray(file.fl)?file.fl:[]).some(l=>String(l?.name||'').toLowerCase().includes(f.label.trim().toLowerCase()))) return false;
  return true;
}
export function sortFiltered(items: MyFile[], field: SortField, asc: boolean, foldersFirst: boolean): MyFile[] {
  const key = (f: MyFile): string | number => {
    switch(field) {
      case 'file_name': return f.fn;
      case 'file_size': return Number(f.fs)||0;
      case 'user_ptime': return Number(f.uppt)||0;
      case 'user_utime': return Number(f.upt || f.uet)||0;
      case 'file_type': return extension(f);
    }
  };
  return [...items].sort((a,b)=>{
    if (foldersFirst && String(a.fc) !== String(b.fc)) return String(a.fc) === '0' ? -1 : 1;
    const x=key(a), y=key(b);
    const cmp=typeof x==='number' && typeof y==='number' ? x-y : String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'});
    return asc ? cmp : -cmp;
  });
}

/** Stable within one shuffle session, independent of normal server sort. */
export function seededShuffle<T>(items: T[], seed: number): T[] {
  const out=[...items];let state=seed>>>0;
  for(let i=out.length-1;i>0;i--){state=(Math.imul(state,1664525)+1013904223)>>>0;const j=Math.floor(state/4294967296*(i+1));const item=out[i]!;out[i]=out[j]!;out[j]=item;}
  return out;
}

export type OfficialFilterPlan = {
  key:string;
  query:Pick<FileListRequestParams,'type'|'suffix'|'star'|'cur'|'show_dir'|'stdir'|'nf'>;
  validation:FileFilter;
  code:number;
};
/** Official list API supports flat recursion and one type OR suffix per request.
 * OR selections are unions; positive star is combined with each query.
 * Broad queries are necessary for unknown file kinds or navigation folders.
 * No automatic walk of every child directory. */
export function planOfficialFilters(f:FileFilter):OfficialFilterPlan[] {
  const recursive=f.recursive;
  const cur=recursive?0:1;
  const make=(query:OfficialFilterPlan['query'],validation:Partial<FileFilter>,code:number):OfficialFilterPlan=>({
    key:JSON.stringify(query),query,validation:normalizeFilter(validation),code
  });
  const broad={cur,show_dir:1,stdir:1,nf:0};
  const files={cur,show_dir:0,stdir:0,nf:0};
  const star=f.preferOfficial&&f.star==='yes'?{star:1}:{};
  const starValidation:Partial<FileFilter>=f.preferOfficial&&f.star==='yes'?{star:'yes'}:{};
  const rawSuffixes=[...new Set(words(f.suffixes).map(s=>s.replace(/^\./,'')).filter(Boolean))];
  const suffixes=rawSuffixes.filter(s=>/^[a-z0-9_+-]{1,32}$/.test(s));
  const typeMap:Partial<Record<FileKind,number>>={document:1,image:2,audio:3,video:4,archive:5,app:6,book:7};
  const needsFolders=f.kinds.includes('folder');
  const folderQuery=make({...broad,nf:1,...star},{kinds:['folder'],...starValidation},1);
  if(!f.preferOfficial)return [make(recursive&&!needsFolders?files:broad,{},0)];
  // Preserve explicit navigation folders; their star and other conditions do not apply.
  if(f.keepFolders&&!recursive)return [make(broad,{},0)];
  if(rawSuffixes.length && rawSuffixes.length===suffixes.length && suffixes.length<=12)
    return suffixes.map(s=>make({...files,suffix:s,...star},{suffixes:s,...starValidation},2));
  if(f.kinds.length && !f.kinds.includes('other')){
    const plans:OfficialFilterPlan[]=[];
    for(const k of new Set(f.kinds)){
      if(k==='folder'){plans.push(folderQuery);continue;}
      const type=typeMap[k];
      if(type)plans.push(make({...files,type,...star},{kinds:[k],...starValidation},3));
    }
    if(plans.length)return plans;
  }
  return [make({...((recursive&&!needsFolders)?files:broad),...star},starValidation,star.star?4:0)];
}
export function planOfficialFilter(f:FileFilter):OfficialFilterPlan|null {
  const plans=planOfficialFilters(f);
  return plans.length===1&&plans[0]!.code!==0?plans[0]!:null;
}
export function validateOfficialPage(items:MyFile[],plan:OfficialFilterPlan):boolean {
  return items.every(item=>matchesFile(item,plan.validation));
}
/** Search is only safe when all remaining predicates can use search metadata.
 * Search lacks quality, duration, star and tag names; never substitute zero.
 * Search dates have unspecified timestamp semantics, so only explicit search dates are pushed down. */
export function requiresOfficialSearch(f:FileFilter):boolean{return !!(f.officialLabelId||f.officialDateFrom||f.officialDateTo);}
export function searchNeedsMetadata(f:FileFilter):boolean{return f.star!=='all'||!!f.label||f.qualities.length>0||f.minMinutes!==null||f.maxMinutes!==null;}
export function planOfficialSearch(f:FileFilter):Omit<FileSearchRequestParams,'cid'|'limit'|'offset'>|null{
  const required=requiresOfficialSearch(f);
  if(!required&&(!f.preferOfficial||!f.recursive||f.keepFolders||searchNeedsMetadata(f)||f.kinds.length>1))return null;
  const keyword=words(f.include)[0]||'';
  if(!keyword&&!required)return null;
  const suffixes=[...new Set(words(f.suffixes).map(s=>s.replace(/^\./,'')).filter(Boolean))];
  const kind=f.kinds.length===1?f.kinds[0]:undefined;
  const map:Partial<Record<FileKind,1|2|3|4|5|6>>={document:1,image:2,audio:3,video:4,archive:5,app:6};
  return {search_value:keyword,...(kind==='folder'?{fc:1}:kind&&kind!=='other'?{fc:2}:{}),...(suffixes.length===1?{suffix:suffixes[0]!}:kind&&map[kind]?{type:map[kind]}:{}),
    ...(f.officialLabelId?{file_label:f.officialLabelId}:{}),...(f.officialDateFrom?{gte_day:f.officialDateFrom}:{}),...(f.officialDateTo?{lte_day:f.officialDateTo}:{})};
}
/** Bounds and progress guards are deliberately separate from server counts. */
export function nextFilterOffset(offset:number,length:number,total:number,added:number):number|null {
  if(!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(length)||length<0)throw new Error('invalid pagination');
  if(length===0){if(offset>=total)return null;throw new Error('empty page before end');}
  if(added===0)throw new Error('repeated page');
  const next=offset+length;
  return next>=total?null:next;
}

export interface FilterPreset { id: string; name: string; filter: FileFilter }
export interface FilterChip { key: string; label: string; patch: Partial<FileFilter> }

/** Each chip removes only its own condition; engine preference stays independent. */
export function filterChips(f: FileFilter): FilterChip[] {
  const chips:FilterChip[]=[];
  for(const k of f.kinds)chips.push({key:'kind:'+k,label:kindOptions.find(o=>o.value===k)?.label||k,patch:{kinds:f.kinds.filter(v=>v!==k)}});
  if(f.minSize!==null||f.maxSize!==null)chips.push({key:'size',label:`大小：${f.minSize??'不限'}–${f.maxSize??'不限'} ${f.sizeUnit}`,patch:{minSize:null,maxSize:null}});
  if(f.include.trim())chips.push({key:'include',label:'包含：'+f.include,patch:{include:''}});
  if(f.exclude.trim())chips.push({key:'exclude',label:'排除：'+f.exclude,patch:{exclude:''}});
  if(f.suffixes.trim())chips.push({key:'suffixes',label:'后缀：'+f.suffixes,patch:{suffixes:''}});
  const names:Record<number,string>={1:'标清',2:'高清',3:'超清',4:'1080P',5:'4K',100:'原画'};
  for(const q of f.qualities)chips.push({key:'quality:'+q,label:names[q]||String(q),patch:{qualities:f.qualities.filter(v=>v!==q)}});
  if(f.minMinutes!==null||f.maxMinutes!==null)chips.push({key:'duration',label:`时长：${f.minMinutes??'不限'}–${f.maxMinutes??'不限'} 分钟`,patch:{minMinutes:null,maxMinutes:null}});
  if(f.uploadedFrom||f.uploadedTo)chips.push({key:'uploaded',label:'上传：'+(f.uploadedFrom||'不限')+'–'+(f.uploadedTo||'不限'),patch:{uploadedFrom:'',uploadedTo:''}});
  if(f.modifiedFrom||f.modifiedTo)chips.push({key:'modified',label:'修改：'+(f.modifiedFrom||'不限')+'–'+(f.modifiedTo||'不限'),patch:{modifiedFrom:'',modifiedTo:''}});
  if(f.star!=='all')chips.push({key:'star',label:f.star==='yes'?'已星标':'未星标',patch:{star:'all'}});
  if(f.label.trim())chips.push({key:'label',label:'标签：'+f.label,patch:{label:''}});
  if(f.recursive)chips.push({key:'recursive',label:'包含子目录',patch:{recursive:false}});
  if(f.officialLabelId)chips.push({key:'officialLabel',label:'标签 ID：'+f.officialLabelId,patch:{officialLabelId:''}});
  if(f.officialDateFrom||f.officialDateTo)chips.push({key:'officialDate',label:'官方日期：'+(f.officialDateFrom||'不限')+'–'+(f.officialDateTo||'不限'),patch:{officialDateFrom:'',officialDateTo:''}});
  if(f.keepFolders&&!f.recursive&&activeFilterCount(f)>0)chips.push({key:'keepFolders',label:'保留文件夹',patch:{keepFolders:false}});
  return chips;
}
export function quickKindFilter(f:FileFilter,kind:FileKind|'all',multi=false):FileFilter {
  const kinds=kind==='all'?[]:multi?(f.kinds.includes(kind)?f.kinds.filter(k=>k!==kind):[...f.kinds,kind]):[kind];
  return normalizeFilter({...f,kinds});
}
export function clearFilterConditions(f:FileFilter):FileFilter {
  return {...emptyFilter(),preferOfficial:f.preferOfficial};
}
/** Preserve unsubmitted edits except fields explicitly changed elsewhere. */
export function mergeFilterDraft(draft:FileFilter,previous:FileFilter,next:FileFilter):FileFilter {
  const merged={...draft};
  for(const key of Object.keys(next) as (keyof FileFilter)[]){
    if(JSON.stringify(previous[key])!==JSON.stringify(next[key]))Object.assign(merged,{[key]:next[key]});
  }
  return normalizeFilter(merged);
}

/** Preserve navigation for size-only filters by default, without disabling native type filters. */
export function preserveFolderForSize(f:FileFilter):boolean{
 return !f.recursive&&!f.kinds.length&&!f.include&&!f.exclude&&!f.suffixes&&!f.qualities.length&&f.minMinutes===null&&f.maxMinutes===null&&!f.uploadedFrom&&!f.uploadedTo&&!f.modifiedFrom&&!f.modifiedTo&&f.star==='all'&&!f.label&&!requiresOfficialSearch(f)&&(f.minSize!==null||f.maxSize!==null);
}
export function matchesDisplayFile(file:MyFile,f:FileFilter):boolean{
 return matchesFile(file,f)||(!f.recursive&&String(file.fc)==='0'&&(preserveFolderForSize(f)||(f.keepFolders&&!f.kinds.includes('folder')&&!requiresOfficialSearch(f))));
}
