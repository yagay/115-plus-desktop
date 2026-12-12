import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyFilter, normalizeFilter, matchesFile, seededShuffle, activeFilterCount, planOfficialFilter, validateOfficialPage, filterChips, quickKindFilter, clearFilterConditions, mergeFilterDraft } from '../src/components/FileExplorer/fileFilter.ts';
const video={fid:'1',fc:'1',fn:'Example.MP4',ico:'mp4',fs:2*1024**3,isv:1,def:4,def2:4,play_long:120,ism:'0',fl:[]};
test('size boundaries and combination',()=>{
  const filter={...emptyFilter(),kinds:['video'],minSize:2,maxSize:2,include:'example',suffixes:'MP4'};
  assert.equal(matchesFile(video,filter),true);
  assert.equal(matchesFile(video,{...filter,maxSize:1}),false);
  assert.equal(matchesFile(video,{...filter,exclude:'example'}),false);
  assert.equal(matchesFile({...video,fc:'0'},filter),false);
});
test('shuffle is repeatable and preserves items',()=>{
  const items=[1,2,3,4,5];const shuffled=seededShuffle(items,42);
  assert.deepEqual(shuffled,seededShuffle(items,42));
  assert.deepEqual([...shuffled].sort(),items);
  assert.deepEqual(items,[1,2,3,4,5]);
});
test('empty filter does not activate scan',()=>assert.equal(activeFilterCount(emptyFilter()),0));

test('persisted filter normalization and independent snapshots',()=>{
 const old=normalizeFilter({kinds:['video'],minSize:'2',qualities:[4]});
 assert.equal(old.minSize,2);assert.equal(activeFilterCount(old),3);
 const next=normalizeFilter({...old,kinds:['folder']});
 assert.deepEqual(old.kinds,['video']);assert.deepEqual(next.kinds,['folder']);
 assert.equal(activeFilterCount(normalizeFilter(undefined)),0);
 assert.equal(matchesFile({...video,fs:'2147483648'},normalizeFilter({minSize:2,maxSize:2})),true);
 assert.equal(matchesFile({...video,fl:null},normalizeFilter({label:'test'})),false);
});

test('official type with local size constraint',()=>{
 const filter=normalizeFilter({kinds:['video'],minSize:2,maxSize:3});
 const plan=planOfficialFilter(filter);
 assert.equal(plan.query.type,4);assert.equal(plan.query.cur,1);
 assert.equal(validateOfficialPage([video],plan),true);
 assert.equal(validateOfficialPage([{...video,isv:0,fn:'a.txt',ico:'txt'}],plan),false);
 assert.equal(matchesFile({...video,fs:1024},filter),false);
});
test('official suffix, folder and positive star',()=>{
 assert.equal(planOfficialFilter(normalizeFilter({suffixes:'.MP4'})).query.suffix,'mp4');
 assert.equal(planOfficialFilter(normalizeFilter({kinds:['folder']})).query.nf,1);
 assert.equal(planOfficialFilter(normalizeFilter({star:'yes'})).query.star,1);
 assert.equal(planOfficialFilter(normalizeFilter({star:'no'})),null);
});
test('ambiguous or traversal filters are not narrowed on server',()=>{
 for(const f of [{kinds:['video','image']},{suffixes:'mp4 mkv'},{recursive:true,kinds:['video']},{keepFolders:true,kinds:['video']},{preferOfficial:false,kinds:['video']}])assert.equal(planOfficialFilter(normalizeFilter(f)),null);
});
test('prefer official is on for existing saved settings',()=>assert.equal(normalizeFilter({}).preferOfficial,true));

test('quick type toggles independently of advanced fields',()=>{
 const original=normalizeFilter({kinds:['video'],minSize:2,preferOfficial:false});
 const multi=quickKindFilter(original,'image',true);
 assert.deepEqual(multi.kinds,['video','image']);
 assert.equal(multi.minSize,2);
 assert.deepEqual(quickKindFilter(multi,'video',true).kinds,['image']);
 assert.deepEqual(quickKindFilter(multi,'all').kinds,[]);
 assert.equal(quickKindFilter(multi,'all').minSize,2);
 assert.equal(clearFilterConditions(original).preferOfficial,false);
});
test('individual chip removal and draft merging preserve unrelated conditions',()=>{
 const original=normalizeFilter({kinds:['video','image'],minSize:2,qualities:[4,5]});
 const chip=filterChips(original).find(c=>c.key==='quality:4');
 const next=normalizeFilter({...original,...chip.patch});
 assert.deepEqual(next.qualities,[5]);assert.equal(next.minSize,2);
 const draft=normalizeFilter({...original,include:'unapplied'});
 const merged=mergeFilterDraft(draft,original,quickKindFilter(original,'audio'));
 assert.deepEqual(merged.kinds,['audio']);assert.equal(merged.include,'unapplied');
});
