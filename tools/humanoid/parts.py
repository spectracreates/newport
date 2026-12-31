import mujoco,trimesh,numpy as np,fast_simplification as fs,json,struct,sys
D='mujoco_menagerie/unitree_g1/';m=mujoco.MjModel.from_xml_path(D+'g1_with_hands.xml');d=mujoco.MjData(m);mujoco.mj_forward(m,d)
bodies=[];geos=[]
for b in range(1,m.nbody):
  j=m.body_jntadr[b];bodies.append(dict(n=m.body(b).name,p=int(m.body_parentid[b])-1,pos=np.round(m.body_pos[b],5).tolist(),q=np.round(m.body_quat[b],6).tolist(),j=m.joint(j).name if j>=0 and m.jnt_type[j]!=0 else None,ax=m.jnt_axis[j].round(3).tolist() if j>=0 else None,r=m.jnt_range[j].round(3).tolist() if j>=0 else None))
R=lambda q:trimesh.transformations.quaternion_matrix(q)
import re
xml=open(D+'g1_with_hands.xml').read();files=dict((f.replace('.STL','').replace('_rev_1_0',''),f) for f in __import__('os').listdir(D+'assets'))
for g in range(m.ngeom):
  if m.geom_type[g]!=7 or m.geom_group[g]!=2:continue
  me=m.geom_dataid[g];n=m.mesh(me).name
  if n=='logo_link':continue
  t=trimesh.load(D+'assets/'+files[n.replace('_rev_1_0','')]);t.merge_vertices()
  # mujoco recentres meshes: undo with mesh_pos/quat
  T=np.eye(4);T=R(m.geom_quat[g]);T[:3,3]=m.geom_pos[g];M=R(m.mesh_quat[me]);M[:3,3]=m.mesh_pos[me];t.apply_transform(T@np.linalg.inv(M))
  geos.append((int(m.geom_bodyid[g])-1,n,m.material(m.geom_matid[g]).name if m.geom_matid[g]>=0 else 'metal',t))
# throw away everything nobody can see from outside (screws, motors, inner walls)
from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
wv=[];wf=[];o=0;own=[]
for i,(b,n,mat,t) in enumerate(geos):
  X=np.eye(4);X[:3,:3]=d.xmat[b+1].reshape(3,3);X[:3,3]=d.xpos[b+1];q=t.copy();q.apply_transform(X);wv.append(q.vertices);wf.append(q.faces+o);o+=len(q.vertices)
geos=[g for g in geos];new=[]
for i,(b,n,mat,t) in enumerate(geos):
  # judge each part against itself and its rigid mates only, since joints move
  mates=[k for k,g in enumerate(geos) if g[0]==b];w=trimesh.util.concatenate([geos[k][3] for k in mates]);ray=RI(w);C=t.triangles_center;N=t.face_normals;seen=np.zeros(len(C),int)
  rs=np.random.default_rng(2)
  for _ in range(48):
    k=rs.normal(size=3);k/=np.linalg.norm(k);dd=np.where((N@k)[:,None]>0,k,-k);seen+=~ray.intersects_any(C+N*.0004,dd)
  k=t.copy();k.update_faces(seen>=2);k.remove_unreferenced_vertices();new.append((b,n,mat,k))
geos=new
tot=sum(len(t.faces) for *_,t in geos);print('tris',tot)
def crease(t,deg):
  f=t.faces;fn=t.face_normals;ar=t.area_faces;c=np.cos(np.radians(deg));vf=[[] for _ in range(len(t.vertices))]
  for i,x in enumerate(f):
    for v in x:vf[v].append(i)
  N=np.zeros((len(f),3,3))
  for i,x in enumerate(f):
    for k,v in enumerate(x):
      a=np.array(vf[v]);s=a[fn[a]@fn[i]>c];q=(fn[s]*ar[s,None]).sum(0) if len(s) else fn[i];l=np.linalg.norm(q);N[i,k]=q/l if l>1e-12 else fn[i]
  return t.vertices[f].reshape(-1,3),N.reshape(-1,3)
def build(target,name,deg):
  parts=[];wv=[];wf=[];o=0;red=[]
  for b,n,mat,t in geos:
    a=max(target*len(t.faces)/tot,0);sm='hand' in n
    want=int(max(400,a*(0.55 if sm else 1.35))) if target>20000 else int(max(60,a*.22) if sm else max(520,a*1.5));want=min(want,len(t.faces))
    if target<9000:
      c=.021 if not sm else .019;k=np.round(t.vertices/c).astype(int);_,inv=np.unique(k,axis=0,return_inverse=True);inv=inv.ravel();nv=np.zeros((inv.max()+1,3));np.add.at(nv,inv,t.vertices);nv/=np.bincount(inv)[:,None];f=inv[t.faces];ok=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2]);f=f[ok];f=f[np.unique(np.sort(f,axis=1),axis=0,return_index=True)[1]];t=trimesh.Trimesh(nv,f,process=False)
    elif want<len(t.faces):
      v,f=fs.simplify(t.vertices.astype('f4'),t.faces.astype('i4'),1-want/len(t.faces),agg=5 if target>20000 else 4);t=trimesh.Trimesh(v,f,process=True)
    t.update_faces(t.nondegenerate_faces())
    if len(t.faces)<4:continue
    red.append((b,n,mat,t))
    X=np.eye(4);X[:3,:3]=d.xmat[b+1].reshape(3,3);X[:3,3]=d.xpos[b+1];q=t.copy();q.apply_transform(X);wv.append(q.vertices);wf.append(q.faces+o);o+=len(q.vertices)
  whole=trimesh.Trimesh(np.vstack(wv),np.vstack(wf),process=False);from trimesh.ray.ray_pyembree import RayMeshIntersector;ray=RayMeshIntersector(whole)
  rs=np.random.default_rng(1);nr=96 if target>20000 else 48;u=rs.normal(size=(nr,3));u/=np.linalg.norm(u,axis=1)[:,None]
  blob=b'';meta=[]
  for b,n,mat,t in red:
    P,N=crease(t,deg);key=np.round(np.hstack([P*20000,N*60])).astype('i4');_,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);P,N=P[ix],N[ix];inv=inv.ravel()
    Rm=d.xmat[b+1].reshape(3,3);WP=P@Rm.T+d.xpos[b+1];WN=N@Rm.T;occ=np.zeros(len(P));wt=np.zeros(len(P))
    for k in u:
      dd=np.where((WN@k)[:,None]>0,k,-k);cs=np.abs(WN@k);loc,ri,_=ray.intersects_location(WP+WN*.0006,dd,multiple_hits=False);dist=np.full(len(P),9.);dist[ri]=np.linalg.norm(loc-(WP+WN*.0006)[ri],axis=1);occ+=cs*np.clip(1-dist/.16,0,1);wt+=cs
    ao=1-occ/wt;lo,hi=P.min(0),P.max(0);pq=np.round((P-lo)/(hi-lo+1e-9)*65535).astype('<u2');nq=np.round(N*127).astype('i1');aq=np.round(np.clip(ao,0,1)*255).astype('u1')
    vb=np.zeros(len(P),dtype=[('p','<u2',3),('a','u1'),('x','u1'),('n','i1',3),('y','i1')]);vb['p']=pq;vb['a']=aq;vb['n']=nq
    big=len(P)>65535;ib=inv.astype('<u4' if big else '<u2').tobytes();ib+=b'\0'*(-len(ib)%4);meta.append(dict(b=b,n=n,m=0 if mat!='black' else 1,v=len(P),i=len(inv),w=4 if big else 2,o=len(blob),lo=lo.round(6).tolist(),s=(hi-lo).round(6).tolist()));blob+=vb.tobytes()+ib
  open(f'{name}.bin','wb').write(blob);print(name,sum(x['i']//3 for x in meta),'tris',sum(x['v'] for x in meta),'verts',len(blob)/1e6,'MB');return meta
if __name__=='__main__':
  hi=build(170000,'hero',32);lo=build(17000,'crowd',42);far=build(8000,'far',70);json.dump(dict(bodies=bodies,hero=hi,crowd=lo,far=far),open('robot.json','w'))
