# Physics models for the browser: the makers' masses, joints and motors, with simple shapes for collisions.
import mujoco,numpy as np,onnx,json,re,os
from onnx import numpy_helper as nh
G=mujoco.mjtGeom;L='mujoco_playground/rss2025/mujoco_playground/_src/locomotion/';O='mujoco_playground/rss2025/mujoco_playground/experimental/sim2sim/onnx/';OUT='phys/';os.makedirs(OUT,exist_ok=True)
def strip(path,keep_keys=True):
  t=open(path).read();base=os.path.dirname(path)
  t=re.sub(r'<include file="([^"]+)"\s*/>',lambda m:re.sub(r'^\s*<mujoco[^>]*>|</mujoco>\s*$','',open(os.path.join(base,m[1])).read()),t)
  t=re.sub(r'<asset>.*?</asset>','',t,flags=re.S);t=re.sub(r'<visual>.*?</visual>','',t,flags=re.S);t=re.sub(r'<statistic[^>]*/>','',t)
  t=re.sub(r'<geom[^>]*\bmesh="[^"]*"[^>]*/>','',t,flags=re.S);t=re.sub(r'<geom[^>]*class="visual"[^>]*/>','',t,flags=re.S);t=re.sub(r'\s(material|meshdir|assetdir|texturedir)="[^"]*"','',t);t=re.sub(r'<camera[^>]*/>|<light[^>]*/>','',t);t=re.sub(r'<geom type="mesh"([^>]*)/>',r'<geom \1/>',t)
  return t
def caps(s,body,geoms):
  b=s.body(body)
  for k,a in geoms:
    g=b.add_geom();g.contype=0;g.conaffinity=1;g.condim=3;g.friction=[.8,.02,.001];g.mass=0;g.group=3
    if k=='c':g.type=G.mjGEOM_CAPSULE;g.fromto=a[:6];g.size=[a[6],0,0]
    if k=='b':g.type=G.mjGEOM_BOX;g.pos=a[:3];g.size=a[3:6]
    if k=='s':g.type=G.mjGEOM_SPHERE;g.pos=a[:3];g.size=[a[3],0,0]
def ball(s,n,r,mass,x):
  b=s.worldbody.add_body(name=n,pos=[x,30,r]);b.add_freejoint();g=b.add_geom(name=n);g.type=G.mjGEOM_SPHERE;g.size=[r,0,0];g.mass=mass;g.contype=1;g.conaffinity=1;g.condim=4;g.friction=[.7,.01,.002];g.solref=[.012,.55]
def save(s,n):
  m=s.compile();x=s.to_xml();open(OUT+n+'.xml','w').write(x);m2=mujoco.MjModel.from_xml_string(x);print(n,'nq',m2.nq,'nu',m2.nu,'ngeom',m2.ngeom,len(x));return m2
def policy(n):
  m=onnx.load(O+n+'_policy.onnx');I={t.name:nh.to_array(t).astype('f4') for t in m.graph.initializer};g=lambda k:next(v for q,v in I.items() if k in q)
  ls=[(g(f'hidden_{i}_1/Cast'),g(f'hidden_{i}_1/BiasAdd')) for i in range(4)];sh=[ls[0][0].shape[0]]+[w.shape[1] for w,_ in ls]
  fl=np.concatenate([g('sub/Read').ravel(),g('truediv_recip').ravel()]+[np.concatenate([w.ravel(),b.ravel()]) for w,b in ls]).astype('<f2');open(OUT+n+'.pol','wb').write(np.array(sh,'<u2').tobytes()+b'\0\0'*(8-len(sh))+fl.tobytes());print(n,sh,fl.nbytes/1e3,'KB')
# humanoid
s=mujoco.MjSpec.from_string(strip(L+'g1/xmls/scene_mjx_feetonly_flat_terrain.xml'))
f=s.geom('floor');f.contype=1;f.conaffinity=1
caps(s,'torso_link',[('b',[.01,0,.17,.075,.1,.14]),('s',[.02,0,.41,.095])]);caps(s,'pelvis',[('b',[0,0,-.07,.07,.08,.07])])
for q in('left','right'):
  k=1 if q=='left' else -1
  caps(s,q+'_hip_yaw_link',[('c',[-.03,0,-.03,-.075,0,-.15,.05])]);caps(s,q+'_knee_link',[('c',[.01,0,-.02,.005,0,-.24,.042])]);caps(s,q+'_shoulder_yaw_link',[('c',[0,0,.02,0,0,-.08,.036])]);caps(s,q+'_elbow_link',[('c',[0,0,0,.1,0,-.01,.032])]);caps(s,q+'_wrist_yaw_link',[('c',[0,0,0,.12,0,0,.034])]);caps(s,q+'_ankle_roll_link',[('c',[-.04,0,-.015,.12,0,-.015,.018])])
ball(s,'ball0',.11,.43,3);ball(s,'ball1',.11,.43,4);ball(s,'ball2',.11,.43,5)
s.option.iterations=6;save(s,'g1');policy('g1')
# robot dog on a road
s=mujoco.MjSpec.from_string(strip(L+'go1/xmls/scene_mjx_feetonly_flat_terrain.xml'))
s.delete(s.geom('floor'));h=s.add_hfield(name='road');h.nrow=h.ncol=160;h.size=[8,8,.25,.1];h.userdata=np.full(160*160,1.).tolist();
g=s.worldbody.add_geom(name='floor');g.type=G.mjGEOM_HFIELD;g.hfieldname='road';g.pos=[0,0,-.25];g.contype=1;g.conaffinity=1;g.condim=3;g.friction=[.8,.005,.0001];g.priority=1
caps(s,'trunk',[('b',[0,0,0,.19,.05,.055]),('b',[.23,0,0,.05,.045,.05])])
for q in('FR','FL','RR','RL'):caps(s,q+'_thigh',[('c',[0,0,-.01,0,0,-.18,.025])]);caps(s,q+'_calf',[('c',[0,0,0,0,0,-.16,.014])])
s.option.iterations=5;save(s,'go1');policy('go1')
# drone
t=strip('mujoco_menagerie/skydio_x2/x2.xml').replace('</worldbody>','<geom name="floor" type="plane" size="0 0 .05"/></worldbody>');t=re.sub(r'<geom size="\.16 \.04 \.02"[^>]*/>','',t);t=t.replace('<geom name="rotor1"','<geom size=".16 .04 .02" pos="0 0 0.02" type="ellipsoid" mass=".325" contype="0" conaffinity="0"/><geom name="rotor1"')
s=mujoco.MjSpec.from_string(t);s.option.timestep=.004;save(s,'x2')
# arm, table and crates
t=strip('mujoco_menagerie/franka_emika_panda/panda.xml');s=mujoco.MjSpec.from_string(t)
f=s.worldbody.add_geom(name='floor');f.type=G.mjGEOM_PLANE;f.size=[0,0,.05];f.friction=[1,.01,.001];f.contype=1;f.conaffinity=1
for g in s.geoms:
  if g.classname and 'pad' in g.classname.name:g.contype=1;g.conaffinity=1;g.friction=[1.6,.05,.002];g.condim=4
caps(s,'hand',[('b',[0,0,.03,.03,.1,.035])]);caps(s,'link5',[('c',[0,0,-.22,0,.05,-.05,.055])]);caps(s,'link7',[('s',[0,0,.05,.05])])
for q in('left_finger','right_finger'):caps(s,q,[('b',[0,.012,.028,.009,.006,.02])])
s.body('hand').add_site(name='grip',pos=[0,0,.1034])
rs=[(.5,-.24),(.5,0),(.5,.24),(.36,.36),(.36,-.36)]
for i,(x,y) in enumerate(rs):
  b=s.worldbody.add_body(name=f'crate{i}',pos=[x,y,.026]);b.add_freejoint();g=b.add_geom(name=f'crate{i}');g.type=G.mjGEOM_BOX;g.size=[.025,.025,.025];g.mass=.12+.06*i;g.condim=4;g.friction=[1.2,.03,.002];g.contype=1;g.conaffinity=1
for k in list(s.keys):s.delete(k)
s.option.timestep=.002;s.option.cone=mujoco.mjtCone.mjCONE_ELLIPTIC;s.option.impratio=10;save(s,'panda')
