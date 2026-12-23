import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { staticFile } from '../src/static.ts';

const dist = resolve('built'), files = new Set([join(dist,'index.html'),join(dist,'sw.js'),join(dist,'assets','app-1.js')]);
const ask = (url:string|undefined) => { const f = staticFile(dist,url,p => files.has(p)); return [f.status,f.file && f.file.slice(dist.length+1).replace(/\\/g,'/'),f.immutable]; };

test('0042 no page address can throw, leave the built folder or get a web page in place of a script',()=>{
  assert.deepEqual(ask('/'),[200,'index.html',false]);
  assert.deepEqual(ask(undefined),[200,'index.html',false]);
  assert.deepEqual(ask('/any/page?x=1#y'),[200,'index.html',false]);
  assert.deepEqual(ask('/sw.js?v=2'),[200,'sw.js',false]);
  assert.deepEqual(ask('/assets/app-1.js'),[200,'assets/app-1.js',true]);
  for (const url of ['/%','/%E0%A4%A','/%00','/assets/old.js','/../.env','/..%2f..%2f.env','/%2e%2e/%2e%2e/x.txt','/..\\..\\x.txt']) assert.deepEqual(ask(url),[404,null,false],url);
  for (const url of ['//','///','//evil.example','/%2f','?','#','x'.repeat(5000)]) assert.doesNotThrow(() => ask(url),url.slice(0,20));
});
