'use strict';
const assert=require('assert');
const m=require('../native/carplay-map/carplay-map-cluster');
const fmt=m.parseArgs([]).fmt;
function screen(full,angle,shape,bgr) {
    const data=Buffer.alloc(1920*720*4);
    for(let row=0;row<720;row++)
        data.fill(Buffer.from([40,125,94,255]),(1920*row+160)*4,(1920*row+(full?1920:1180))*4);
    const x=full?1090:670, y=full?590:560;
    for(let dy=-50;dy<=50;dy++)for(let dx=-50;dx<=50;dx++){
        const a=dx*Math.cos(angle)+dy*Math.sin(angle), b=dy*Math.cos(angle)-dx*Math.sin(angle);
        const inside=shape==='box'?true:shape==='circle'?a*a+b*b<900:
            shape==='arrow' && Math.abs(a)<(b+38)*0.54 && b<15+Math.abs(a)*0.46;
        if(inside) data.set(bgr?[15,180,254,255]:[254,180,15,255],((y+dy)*1920+x+dx)*4);
    }
    return {width:1920,height:720,channels:4,bgr:bgr,data:data};
}
const pick=m.stableLayout();
for(const full of [false,true,false]) {
    const img=screen(full,0,'arrow',true);
    const result=m.layout(img,fmt);
    assert(result); assert.strictEqual(pick(result),null); assert(pick(result));
    assert.equal(m.processToYUV(img,{outW:1088,outH:480,crop:result.crop,fit:'cover'}).length,783360);
    for(let angle=0;angle<360;angle+=15) {
        const d=m.layout(screen(full,angle*Math.PI/180,'arrow',angle%30===0),fmt);
        assert(d,'angle '+angle);assert.equal(d.name,full?'fullscreen':'dashboard');
        const rect=m.sourceRect(d.crop,1088,480,'cover');
        assert.equal(rect.w,1020);assert.equal(rect.h,450);
        assert(Math.abs((full?590:560)-rect.y-351)<15);
        assert(Math.abs((full?1090:670)-rect.x-510)<15);
    }
    for(const shape of ['box','circle','none']) assert.strictEqual(m.layout(screen(full,0,shape,false),fmt),null);
}
assert.strictEqual(pick(null),null);
assert.strictEqual(m.layout({width:1280,height:720},fmt),null);
console.log('PASS 72 orientations/layouts, two-frame gating, 1088x480 YUV, negative examples');
