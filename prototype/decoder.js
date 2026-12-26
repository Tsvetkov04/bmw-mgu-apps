'use strict';
// Bench only. One dedicated raw H.264 Annex B stream per session.
const {spawn}=require('node:child_process');
const {pipeline}=require('node:stream/promises');
const {Writable}=require('node:stream');
const {bytes}=require('./map-source');

function frames(onFrame) {
  let buf=Buffer.allocUnsafe(bytes), pos=0;
  return new Writable({
    write(chunk,enc,done) {
      try {
        for(let i=0;i<chunk.length;) {
          const n=Math.min(bytes-pos,chunk.length-i);
          chunk.copy(buf,pos,i,i+n);
          i+=n; pos+=n;
          if(pos===bytes) {
            onFrame(buf);
            buf=Buffer.allocUnsafe(bytes); pos=0;
          }
        }
      } catch(e) {return done(e);}
      done();
    },
    final(done) {done(pos?new Error('Incomplete I420 frame'):null);}
  });
}

// Never use local decoder timestamps to assert freshness on a vehicle.
async function decode(input,source) {
  const filter='scale=1088:480:force_original_aspect_ratio=decrease:force_divisible_by=2:out_range=full:out_color_matrix=bt601,format=yuv420p,pad=1088:480:(ow-iw)/2:(oh-ih)/2:black';
  const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-xerror',
    '-protocol_whitelist','pipe','-threads','1','-f','h264','-i','pipe:0',
    '-an','-vf',filter,'-fps_mode','passthrough','-pix_fmt','yuv420p',
    '-f','rawvideo','pipe:1'],{stdio:['pipe','pipe','pipe']});
  let error='', count=0;
  ff.stderr.on('data',d=>{error=(error+d.toString()).slice(-512);});
  const exit=new Promise((resolve,reject)=>{
    ff.once('error',reject);
    ff.once('close',code=>code===0?resolve():reject(new Error(error||'Decoder failed')));
  });
  source.watch();
  try {
    await Promise.all([exit,pipeline(input,ff.stdin),pipeline(ff.stdout,frames(frame=>{
      if(source.push('independent',frame,source.clock())) count++;
    }))]);
    if(!count) throw new Error('No accepted frames');
    return count;
  } finally {
    input.destroy();
    if(ff.exitCode===null) ff.kill();
    source.close();
  }
}
module.exports={decode,frames};
