import test from 'node:test';
import assert from 'node:assert/strict';
import {createLane,appendPage,DirectoryCache,sourceIdentity,cooldownMs} from '../src/components/FileExplorer/directoryPagingCoordinator.ts';
import {normalizeFilter,planOfficialFilters,matchesDisplayFile} from '../src/components/FileExplorer/fileFilter.ts';
test('physical offset advances before dedupe',()=>{
 const lane=createLane('a',{}),raw=new Map();
 appendPage(lane,{items:[{fid:'1'},{fid:'2'}],count:4},raw);
 appendPage(lane,{items:[{fid:'2'},{fid:'3'}],count:4},raw);
 assert.equal(lane.offset,4);assert.equal(raw.size,3);assert.equal(lane.done,true);
});
test('incomplete page does not corrupt prior cursor',()=>{
 const lane=createLane('a',{}),raw=new Map();
 appendPage(lane,{items:[{fid:'1'}],count:3},raw);
 assert.throws(()=>appendPage(lane,{items:[],count:3},raw));
 assert.throws(()=>appendPage(lane,{items:[{fid:'1'}],count:3},raw));
 assert.equal(lane.offset,1);assert.equal(raw.size,1);
});
test('size, quality and duration do not change native list source',()=>{
 const a=normalizeFilter({kinds:['video']}),b=normalizeFilter({...a,minSize:3,qualities:[4],minMinutes:4});
 const key=f=>sourceIdentity('account','0',{},planOfficialFilters(f).map(p=>p.query),null,false);
 assert.equal(key(a),key(b));assert.notEqual(key(a),key(normalizeFilter({...a,recursive:true})));
});
test('size only preserves folders',()=>{
 assert.equal(matchesDisplayFile({fid:'1',fc:'0',fn:'folder'},normalizeFilter({minSize:4})),true);
 assert.equal(matchesDisplayFile({fid:'1',fc:'0',fn:'folder'},normalizeFilter({minSize:4,kinds:['video']})),false);
});
test('bounded cache and cooldown',()=>{const c=new DirectoryCache(1);c.put('a',{at:Date.now()});c.put('b',{at:Date.now()});assert.equal(c.get('a'),undefined);assert.equal(cooldownMs(405),300000);});
