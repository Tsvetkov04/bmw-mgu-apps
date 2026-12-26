'use strict';
// Exercise the production loop with a fake clock, gate, renderer and capture.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const file=require.resolve('../native/carplay-map/carplay-map-cluster');
const m=require(file);
const {MapToggleControl}=require('../apps/carplay_map_toggle/src/control');
const control=new MapToggleControl({log:{warn(){},info(){}}});
control.ctl.link='up';
let now=0,tasks=[],count=0,visible=false,failed=false,gate={front:false},notify,status,command;
function advance(limit){
    while(tasks.length){
        tasks.sort((a,b)=>a.t-b.t);
        if(tasks[0].t>limit)break;
        const task=tasks.shift();now=task.t;task.fn();
    }
    now=limit;
}
class Mock {
    on(){} video(o){assert.equal(o.target,'map');return 1} connect(){}
    frame(ref,b){assert.equal(b.length,783360);if(failed)return false;count++;return true}
    set(ref,o){visible=o.visible}
}
const mod={exports:{}};
const env={module:mod,require:p=>p.includes('cluster_render_client')?{ClusterRender:Mock}:require(p),
    process:{argv:['node',file,'--fps','6'],on(){},pid:1,hrtime:t=>[0,(now-(t?t[1]/1e6:0))*1e6]},
    console,Buffer,setTimeout:(fn,n)=>{let item={fn,t:now+n};tasks.push(item);return item},
    clearTimeout:item=>{tasks=tasks.filter(x=>x!==item)},
    fakeGate:(f,l,cb)=>{notify=cb;return gate},
    fakeControl:(p,s,c)=>{status=s;command=c;return {status(){}}},
    fakeGrab:(a,cb)=>cb(null,{width:0,height:0})};
vm.runInNewContext(fs.readFileSync(file,'utf8')+'\nstartControl=fakeControl;startGate=fakeGate;grab=fakeGrab;main();',env);
control.ctl.send=o=>command(o.cmd);
function refresh(){control._onMessage(status());return control.panel()}
assert(refresh().ready);control.action('zoom');control.action('lift');
assert(status().zoom && status().lift===40);
control.action('test');assert(refresh().testing);
advance(5000);gate.front=true;notify(true,'projected');advance(10000);gate.front=false;notify(false,'menu');
advance(29990);assert(visible);assert.equal(count,120);
advance(30001);assert(!visible);assert.equal(status().lastTest.reason,'done');assert(!refresh().testing);
control.action('test');refresh();control.action('test');assert(!visible);assert.equal(status().lastTest.reason,'cancel');
failed=true;command('test');assert(!visible);assert.equal(status().lastTest.reason,'error');
assert(!m.testAtlas(30).equals(m.testAtlas(29)));
for(const y of [0,200,270])for(const zoom of [true,false])for(const lift of [0,40,80]){
 const c=m.tuneCrop({x:160,y,w:1020,h:450},zoom,lift);
 assert(c.y+c.h<=720 && c.w*480===1088*c.h);
}
console.log('PASS 120 parking frames, transitions, timeout, cancel, renderer rejection, crop limits');
