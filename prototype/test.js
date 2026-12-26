'use strict';
const assert=require('assert'),{MapSource,atlas,bytes}=require('./map-source');
let time=0,visible=false,count=0;
const mock={set:(ref,v)=>visible=v.visible,frame:(ref,b,n)=>{assert.equal(n,count++);assert.equal(b.length,bytes);}};
const s=new MapSource(mock,1,()=>time);
const f=Buffer.alloc(bytes,90),y=1088*480;
f.fill(120,y,y+y/4);f.fill(160,y+y/4);
const a=atlas(f);
for(let i=0;i<bytes;i++)assert.equal(a[i],i<y?90:(i-y)%1088<544?120:160);
s.state(true,true,true);
assert(s.push('dashboard',a,time));assert(visible);
s.state(true,true,false);assert(!visible);
assert(!s.push('dashboard',a,++time));
for(let i=0;i<360;i++){
  time+=1000/6;
  s.state(true,true,i%60<10);
  assert(s.push('independent',f,time));assert(visible);
  assert(!s.push('dashboard',a,time));
}
assert(!s.push('independent',f,time));
assert(!s.push('independent',f.slice(1),time+1));
time+=1100;s.tick();assert(!visible);
assert(!s.push('independent',f,time-1100));
s.state(true,true,true);assert(s.push('dashboard',a,time));
s.state(true,false,false);assert(!visible);
s.state(true,true,false);assert(s.push('independent',f,++time));
s.state(false,true,false);assert(!visible);
assert(!s.push('independent',f,++time));s.close();
console.log('PASS: atlas, dashboard, 360 frames, stale input, disconnect, disable');
