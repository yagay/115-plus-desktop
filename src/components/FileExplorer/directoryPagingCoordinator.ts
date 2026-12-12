/** Pure paging state. A server cursor is never derived from the filtered or deduplicated list. */
export interface Identified {fid:string}
export interface PagingLane<Q> {key:string;query:Q;offset:number;total:number|null;done:boolean;ids:Set<string>}
export interface PagingBatch<T> {items:T[];count:number;offset?:number;limit?:number}
export function createLane<Q>(key:string,query:Q):PagingLane<Q>{return {key,query,offset:0,total:null,done:false,ids:new Set()};}
export function appendPage<T extends Identified,Q>(lane:PagingLane<Q>,batch:PagingBatch<T>,target:Map<string,T>,maxOffset=Number.MAX_SAFE_INTEGER){
 if(lane.done)throw new Error('completed lane');
 if(!Array.isArray(batch.items)||!Number.isSafeInteger(batch.count)||batch.count<0)throw new Error('invalid page count');
 if(batch.offset!==undefined&&batch.offset!==lane.offset)throw new Error('unexpected offset');
 const staged=new Map<string,T>();
 for(const item of batch.items){if(item.fid==null||!String(item.fid))throw new Error('missing file id');staged.set(String(item.fid),item);}
 const added=[...staged.keys()].filter(id=>!lane.ids.has(id)).length;
 const next=lane.offset+batch.items.length;
 if(batch.items.length===0&&lane.offset<batch.count)throw new Error('empty page before reported end');
 if(batch.items.length>0&&added===0)throw new Error('repeated page');
 if(next>maxOffset)throw new Error('server offset cap');
 for(const [id,item] of staged){lane.ids.add(id);target.set(id,item);}
 lane.offset=next;lane.total=batch.count;lane.done=next>=batch.count;
}
export class DirectoryCache<T extends {at:number}>{
 private records=new Map<string,T>();
 private max:number;
 private ttl:number;
 constructor(max=5,ttl=120000){this.max=max;this.ttl=ttl;}
 get(key:string){const v=this.records.get(key);if(!v)return undefined;if(Date.now()-v.at>this.ttl){this.records.delete(key);return undefined;}this.records.delete(key);this.records.set(key,v);return v;}
 put(key:string,value:T){this.records.delete(key);this.records.set(key,value);while(this.records.size>this.max){const first=this.records.keys().next().value;if(first===undefined)break;this.records.delete(first);}}
 clear(){this.records.clear();}
}
export function canonicalQuery(query:object){return JSON.stringify(Object.entries(query).sort(([a],[b])=>a.localeCompare(b)));}
export function sourceIdentity(account:string,cid:string,order:object,queries:object[],search:object|null,hydrate:boolean){
 return JSON.stringify([account,cid,canonicalQuery(order),queries.map(canonicalQuery).sort(),search?canonicalQuery(search):null,hydrate]);
}
export function errorCode(error:unknown):number{
 const e=error as {code?:number;errno?:number;status?:number}|null;
 return Number(e?.status??e?.code??e?.errno??0);
}
export function cooldownMs(code:number){return code===405?300000:[429,503,911,20130827].includes(code)?60000:0;}
