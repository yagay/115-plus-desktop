import type { MyFile, SortField, FileListRequestParams } from '@/api/types/file';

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
}
export const emptyFilter = (): FileFilter => ({
  kinds: [], minSize: null, maxSize: null, sizeUnit: 'GB', include: '', exclude: '',
  suffixes: '', qualities: [], minMinutes: null, maxMinutes: null,
  uploadedFrom: '', uploadedTo: '', modifiedFrom: '', modifiedTo: '',
  star: 'all', label: '', recursive: false, keepFolders: false, preferOfficial: true,
});
export function normalizeFilter(raw: Partial<FileFilter> | null | undefined): FileFilter {
  const d=emptyFilter(),r=raw||{};
  const validKinds=new Set<FileKind>(['folder','video','image','audio','document','archive','app','book','other']);
  const numeric=(v:unknown):number|null=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;};
  const str=(v:unknown)=>typeof v==='string'?v:'';
  return {...d,kinds:Array.isArray(r.kinds)?r.kinds.filter(k=>validKinds.has(k)):[],qualities:Array.isArray(r.qualities)?r.qualities.map(Number).filter(n=>[1,2,3,4,5,100].includes(n)):[],minSize:numeric(r.minSize),maxSize:numeric(r.maxSize),minMinutes:numeric(r.minMinutes),maxMinutes:numeric(r.maxMinutes),sizeUnit:r.sizeUnit==='MB'?'MB':'GB',include:str(r.include),exclude:str(r.exclude),suffixes:str(r.suffixes),uploadedFrom:str(r.uploadedFrom),uploadedTo:str(r.uploadedTo),modifiedFrom:str(r.modifiedFrom),modifiedTo:str(r.modifiedTo),label:str(r.label),star:r.star==='yes'||r.star==='no'?r.star:'all',recursive:r.recursive===true,keepFolders:r.keepFolders===true,preferOfficial:r.preferOfficial!==false};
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
    f.modifiedFrom || f.modifiedTo, f.star !== 'all', f.label.trim(), f.recursive].filter(Boolean).length;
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
  ].filter((x): x is string => typeof x === 'string' && !!x);
}
function inRange(value: number | null, min: number | null, max: number | null) {
  return (min === null && max === null) || (value !== null && Number.isFinite(value) &&
    (min === null || value >= min) && (max === null || value <= max));
}
function dateRange(raw: number, from: string, to: string) {
  if (!from && !to) return true;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return false;
  const t = n < 1e12 ? n * 1000 : n;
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
  key: string;
  query: Pick<FileListRequestParams,'type'|'suffix'|'star'|'cur'|'show_dir'|'stdir'|'nf'>;
  validation: FileFilter;
  code: number;
};

/**
 * /open/ufile/files accepts a single type or suffix; suffix takes precedence.
 * star=0 means ALL, never "unstarred". Use one selective predicate, then apply
 * the full original filter locally. Do not narrow directory traversal or hide
 * navigation folders. A complete snapshot can satisfy any later filter.
 */
export function planOfficialFilter(f:FileFilter):OfficialFilterPlan|null {
  if(!f.preferOfficial||f.recursive||f.keepFolders)return null;
  const suffixes=[...new Set(words(f.suffixes).map(s=>s.replace(/^\./,'')).filter(Boolean))];
  const onlyKind=f.kinds.length===1?f.kinds[0]:undefined;
  const typeMap:Partial<Record<FileKind,number>>={document:1,image:2,audio:3,video:4,archive:5,app:6,book:7};
  const fileOnly={cur:1,show_dir:0,stdir:0,nf:0};
  if(onlyKind==='folder')return {key:'folder',query:{cur:1,show_dir:1,nf:1},validation:normalizeFilter({kinds:['folder']}),code:1};
  if(suffixes.length===1 && /^[a-z0-9_+-]{1,32}$/.test(suffixes[0]!)){
    const suffix=suffixes[0]!;
    return {key:'suffix:'+suffix,query:{...fileOnly,suffix},validation:normalizeFilter({suffixes:suffix}),code:2};
  }
  const type=onlyKind?typeMap[onlyKind]:undefined;
  if(type)return {key:'type:'+type,query:{...fileOnly,type},validation:normalizeFilter({kinds:[onlyKind!]}),code:3};
  if(f.star==='yes')return {key:'star',query:{cur:1,show_dir:1,stdir:1,star:1,nf:0},validation:normalizeFilter({star:'yes'}),code:4};
  return null;
}
export function validateOfficialPage(items:MyFile[],plan:OfficialFilterPlan):boolean {
  return items.every(item=>matchesFile(item,plan.validation));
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
