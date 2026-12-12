import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyFilter, normalizeFilter, matchesFile, seededShuffle, activeFilterCount, planOfficialFilter, planOfficialFilters, planOfficialSearch, requiresOfficialSearch, searchNeedsMetadata, nextFilterOffset, validateOfficialPage, filterChips, quickKindFilter, clearFilterConditions, mergeFilterDraft } from '../src/components/FileExplorer/fileFilter.ts';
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
test('official recursion and OR queries',()=>{
 const plans=planOfficialFilters(normalizeFilter({recursive:true,kinds:['video','image'],star:'yes'}));
 assert.deepEqual(plans.map(p=>p.query.type),[4,2]);assert.ok(plans.every(p=>p.query.cur===0&&p.query.show_dir===0&&p.query.star===1));
 assert.deepEqual(planOfficialFilters(normalizeFilter({suffixes:'mp4 mkv'})).map(p=>p.query.suffix),['mp4','mkv']);
 assert.equal(planOfficialFilters(normalizeFilter({keepFolders:true,kinds:['video']}))[0].code,0);
 assert.equal(planOfficialFilters(normalizeFilter({preferOfficial:false,recursive:true,kinds:['video']}))[0].query.cur,0);
});
test('recursive search only uses compatible metadata',()=>{
 assert.equal(planOfficialSearch(normalizeFilter({recursive:true,include:'sample name',kinds:['video']})).search_value,'sample');
 assert.equal(planOfficialSearch(normalizeFilter({recursive:true,include:'sample',qualities:[4]})),null);
 assert.equal(planOfficialSearch(normalizeFilter({recursive:true,include:'sample',star:'yes'})),null);
});
test('pagination cannot spin on empty or repeated pages',()=>{
 assert.equal(nextFilterOffset(0,1000,1001,1000),1000);
 assert.equal(nextFilterOffset(1000,1,1001,1),null);
 assert.throws(()=>nextFilterOffset(1000,0,1001,0));
 assert.throws(()=>nextFilterOffset(1000,1000,2000,0));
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

test('native search label/date are retained even when metadata hydration is needed',()=>{
 const f=normalizeFilter({officialLabelId:'123',officialDateFrom:'2026-01-01',officialDateTo:'2026-02-01',qualities:[4],recursive:true});
 const q=planOfficialSearch(f);
 assert.equal(requiresOfficialSearch(f),true);
 assert.equal(searchNeedsMetadata(f),true);
 assert.equal(q.file_label,'123');assert.equal(q.gte_day,'2026-01-01');assert.equal(q.lte_day,'2026-02-01');
 assert.equal(activeFilterCount(f),4);
});
