import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyFilter, matchesFile, seededShuffle, activeFilterCount } from '../src/components/FileExplorer/fileFilter.ts';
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
