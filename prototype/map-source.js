'use strict';
// Offline integration module. Accept only decoded, dedicated map frames.
const width=1088, height=480, y=width*height, bytes=y*3/2;
function atlas(i420) {
  if (!Buffer.isBuffer(i420) || i420.length!==bytes) throw Error('Invalid 1088x480 I420');
  const out=Buffer.alloc(bytes);
  i420.copy(out,0,0,y);
  for(let row=0; row<height/2; row++){
    const u=y+row*width/2, v=u+y/4, dst=y+row*width;
    i420.copy(out,dst,u,u+width/2);
    i420.copy(out,dst+width/2,v,v+width/2);
  }
  return out;
}
class MapSource {
  constructor(renderer,ref,clock=()=>{const t=process.hrtime();return t[0]*1000+t[1]/1e6;}) {
    this.r=renderer;this.ref=ref;this.clock=clock;this.seq=0;
    this.enabled=false;this.connected=false;this.dashboard=false;
    this.reset();
  }
  reset(){
    this.last={independent:-Infinity,dashboard:-Infinity};
    this.since=this.clock();this.hide();
  }
  hide(){
    this.source=null;this.r.set(this.ref,{visible:false});
  }
  state(enabled,connected,dashboard){
    const changed=this.enabled!==enabled||this.connected!==connected;
    const screenChanged=this.dashboard!==dashboard;
    this.enabled=enabled;this.connected=connected;this.dashboard=dashboard;
    if(changed) this.reset();
    if(screenChanged) this.dashboardSince=this.clock();
    if(!dashboard && this.source==='dashboard') this.hide();
    this.tick();
  }
  tick(){
    if(this.source && this.clock()-this.last[this.source]>=1000) this.hide();
  }
  push(kind,frame,stamp){
    this.tick();
    const now=this.clock();
    if(!this.enabled||!this.connected||!Number.isFinite(stamp)||stamp<this.since||
        stamp>now||now-stamp>=1000||!Buffer.isBuffer(frame)||frame.length!==bytes) return false;
    if(kind==='dashboard'){
      if(!this.dashboard||stamp<this.dashboardSince||this.source==='independent')return false;
    }else if(kind!=='independent')return false;
    if(stamp<=this.last[kind]) return false;
    try{
      this.r.frame(this.ref,kind==='independent'?atlas(frame):frame,this.seq++);
      if(!this.source)this.r.set(this.ref,{visible:true});
      this.source=kind;this.last[kind]=stamp;
      return true;
    }catch(err){this.hide();throw err;}
  }
  watch(){if(!this.timer)this.timer=setInterval(()=>this.tick(),100);}
  close(){clearInterval(this.timer);this.timer=null;this.state(false,false,false);}
}
module.exports={MapSource,atlas,bytes};
