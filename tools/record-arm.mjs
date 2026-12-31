import load from "../node_modules/@mujoco/mujoco/mujoco.js";import fs from "fs";import * as S from "../src/robots/phys/sim.mjs";
const P=new URL("../public/phys/",import.meta.url).pathname,mj=await load(),a=new S.Arm(mj,fs.readFileSync(P+"panda.xml","utf8"));
const names=[...new Set(JSON.parse(fs.readFileSync(P+"panda.json")).map(m=>m.b)),"crate1"],ids=names.map(n=>a.body(n)),rest=[.42,0,.42];
// one crate, there and back, so the clip loops
[0,2,3,4].forEach((i)=>{const q=a.d.qpos,k=a.adr[i];q[k]=-3-i;});
const A=[.5,0],B=[.48,.26];let legs=[[A,B],[B,A]],L=0,st=0,w=0;a.speed=.8;a.goal=rest;a.left=9;let done=false;
a.plan=()=>{w+=.01;const n=()=>{st++;w=0;a.left=9};if(L>1){a.goal=rest;if(a.left<.004&&w>1.4)done=true;return}const [f,t]=legs[L];const go=(p,z,e)=>{a.goal=[...p,z];return a.left<e&&w>.1};
if(st==0){a.grip=255;if(go(f,.2,.012))n()}else if(st==1){if(go(f,.025,.005))n()}else if(st==2){a.grip=0;if(w>.4)n()}else if(st==3){if(go(f,.26,.02))n()}else if(st==4){if(go(t,.26,.012))n()}else if(st==5){if(go(t,.029,.004)||w>3)n()}else if(st==6){a.grip=255;if(w>.35)n()}else if(go(t,.24,.02)){L++;st=0;w=0;a.left=9}};
for(let i=0;i<100;i++){a.goal=rest;const p=a.plan;a.plan=()=>{};a.run(.02+1e-9);a.plan=p}
const F=[];for(let i=0;i<2000&&!done;i++){a.run(.02+1e-9);if(i%3==0){const {xpos:p,xquat:q}=a.d;F.push(ids.flatMap(k=>[...p.subarray(k*3,k*3+3),...q.subarray(k*4,k*4+4)].map(v=>+v.toFixed(4))))}}
console.log("frames",F.length,"sec",F.length/25,a.crate(1).map(v=>v.toFixed(3)));for(let k=1;k<=10;k++){const u=k/10;F[F.length-11+k]=F[F.length-11+k].map((v,j)=>+(v*(1-u)+F[0][j]*u).toFixed(4))}
fs.writeFileSync(P+"arm.json",JSON.stringify({names,fps:16.667,f:F}));console.log(fs.statSync(P+"arm.json").size)
