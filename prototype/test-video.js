'use strict';
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {Readable}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const {MapSource,bytes}=require('./map-source');
const {decode,frames}=require('./decoder');

async function run(){
  const fixture=spawnSync('ffmpeg',['-loglevel','error','-f','lavfi','-i',
    'testsrc2=size=640x360:rate=6','-frames:v','360','-c:v','libx264',
    '-preset','ultrafast','-tune','zerolatency','-f','h264','pipe:1'],{maxBuffer:32*1024*1024});
  assert.equal(fixture.status,0,String(fixture.stderr));
  let shown=false, hideCount=0, previous=null, changes=0, n=0;
  const source=new MapSource({
    set(ref,{visible}){if(shown&&!visible) hideCount++; shown=visible;},
    frame(ref,b,idx){
      assert.equal(idx,n++);
      assert.equal(b.length,bytes);
      if(previous&&!previous.equals(b)) changes++;
      previous=b;
      if(idx%30===0)source.state(true,true,idx%60===0);
    }
  },1);
  source.state(true,true,false);
  const count=await decode(Readable.from([fixture.stdout]),source);
  assert.equal(count,360);assert.equal(changes,359);
  assert.equal(shown,false);assert.equal(hideCount,1);
  console.log('PASS H264: 360 frames, 359 changes, 12 screen transitions, hidden at EOF');
  source.state(true,true,false);
  source.watch();
  try {
    source.push('independent',Buffer.alloc(bytes),source.clock());
    assert(shown);
    await new Promise(resolve=>setTimeout(resolve,1250));
    assert(!shown);
  } finally {source.close();}
  await assert.rejects(pipeline(Readable.from([Buffer.alloc(10)]),frames(()=>assert.fail())),/Incomplete/);
  source.state(true,true,false);
  await assert.rejects(decode(Readable.from([Buffer.from('bad input')]),source));
  assert(!shown);
  console.log('PASS: stall watchdog, incomplete frame, invalid stream');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
