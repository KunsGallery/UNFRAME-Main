import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {downloadName,uniqueNames,safeName,crc32,zipFiles} from '../js/artwork-download.js';
test('downloaded works read as artist, number and title',()=>{
 assert.equal(downloadName({artist:'강로사',title:'Off Beat',index:4,type:'image/png'}),'강로사_05_Off Beat.png');
 assert.equal(downloadName({title:'a/b:c?',index:0,type:'image/webp'}),'01_a b c.webp');
 assert.equal(downloadName({artist:'김하늘',title:'',index:9}),'김하늘_10_untitled.jpg');
 assert.equal(safeName('x'.repeat(100)).length,80);
 assert.deepEqual(uniqueNames(['a.png','a.png','b.jpg','a.png']),['a.png','a (2).png','b.jpg','a (3).png']);
});
test('the ZIP opens and keeps Korean names and exact bytes',()=>{
 assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);
 const files=[{name:'강로사_01_사소한 이상 현상.png',bytes:Uint8Array.from([137,80,78,71,1,2,3])},{name:'강로사_02_key.jpg',bytes:new Uint8Array(5000).map((_,i)=>i%251)}];
 const dir=mkdtempSync(join(tmpdir(),'zip-')),zip=join(dir,'a.zip');writeFileSync(zip,zipFiles(files));
 // Python's zipfile reads the UTF-8 flag like Finder and Windows Explorer do.
 execFileSync('python3',['-I','-c','import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;z.extractall(sys.argv[2])',zip,join(dir,'out')]);
 assert.deepEqual(readdirSync(join(dir,'out')).sort(),files.map(file=>file.name).sort());
 for(const file of files)assert.deepEqual(new Uint8Array(readFileSync(join(dir,'out',file.name))),file.bytes);
});
