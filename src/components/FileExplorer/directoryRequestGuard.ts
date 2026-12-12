import {cooldownMs,errorCode} from './directoryPagingCoordinator';
type Request<T>={send:()=>PromiseLike<T>;abort:()=>void};
type Flight<T>={promise:Promise<T>;abort:()=>void;users:number;settled:boolean};
// Shared within this webview. Account-scoped keys do not contain credentials.
const flights=new Map<string,Flight<unknown>>();
const cooldowns=new Map<string,number>();
export function guardedDirectoryRequest<T>(account:string,key:string,create:()=>Request<T>){
 const until=cooldowns.get(account)||0;
 if(Date.now()<until)return {promise:Promise.reject(Object.assign(new Error('directory cooldown'),{code:429})),abort:()=>{}};
 const scoped=JSON.stringify([account,key]);let flight=flights.get(scoped) as Flight<T>|undefined;
 if(!flight){
  const request=create();let timer:ReturnType<typeof setTimeout>|undefined;
  let rejectAbort:(reason:unknown)=>void=()=>{};
  const aborted=new Promise<never>((_,reject)=>{rejectAbort=reject;});
  const work=Promise.resolve().then(()=>request.send());
  const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{try{request.abort();}catch{}reject(new Error('directory request timeout'));},45000);});
  const current:Flight<T>={promise:Promise.race([work,timeout,aborted]),abort:()=>{try{request.abort();}catch{}rejectAbort(new DOMException('Cancelled','AbortError'));},users:0,settled:false};
  current.promise=current.promise.catch(error=>{const ms=cooldownMs(errorCode(error));if(ms)cooldowns.set(account,Date.now()+ms);throw error;}).finally(()=>{clearTimeout(timer);current.settled=true;if(flights.get(scoped)===current)flights.delete(scoped);});
  flight=current;flights.set(scoped,current as Flight<unknown>);
 }
 const current=flight;current.users++;let released=false;
 const release=()=>{if(released)return;released=true;current.users--;if(!current.settled&&current.users<=0){if(flights.get(scoped)===current)flights.delete(scoped);current.abort();}};
 return {promise:current.promise.finally(release),abort:release};
}
