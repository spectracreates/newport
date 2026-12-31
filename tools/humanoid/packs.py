# Packs a maker's visual model for the web: hidden parts removed, simplified, soft shadows baked in.
import mujoco,trimesh,numpy as np,fast_simplification as fs,json,os,sys
from PIL import Image
from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
Q=trimesh.transformations.quaternion_matrix
def crease(t,deg):
  f=t.faces;fn=t.face_normals;ar=t.area_faces;c=np.cos(np.radians(deg));vf=[[] for _ in range(len(t.vertices))]
  for i,x in enumerate(f):
    for v in x:vf[v].append(i)
  N=np.zeros((len(f),3,3))
  for i,x in enumerate(f):
    for k,v in enumerate(x):
      a=np.array(vf[v]);s=a[fn[a]@fn[i]>c];q=(fn[s]*ar[s,None]).sum(0) if len(s) else fn[i];l=np.linalg.norm(q);N[i,k]=q/l if l>1e-12 else fn[i]
  return t.vertices[f].reshape(-1,3),N.reshape(-1,3)
def pack(xml,name,target,deg=35,qpos=None,cluster=None,tint=None,wrap=None):
  m=mujoco.MjModel.from_xml_path(xml);d=mujoco.MjData(m)
  if qpos is not None:d.qpos[:len(qpos)]=qpos
  mujoco.mj_forward(m,d);G=[]
  for g in range(m.ngeom):
    if m.geom_type[g]!=7 or m.geom_group[g]!=2:continue
    me=m.geom_dataid[g];va,vn,fa,fn=m.mesh_vertadr[me],m.mesh_vertnum[me],m.mesh_faceadr[me],m.mesh_facenum[me];t=trimesh.Trimesh(m.mesh_vert[va:va+vn].copy(),m.mesh_face[fa:fa+fn].copy(),process=False)
    mat=m.geom_matid[g];rgb=(m.mat_rgba[mat] if mat>=0 else m.geom_rgba[g])[:3].copy();fc=np.repeat(rgb[None],fn,0)
    if mat>=0 and (m.mat_texid[mat]>=0).any():
      tx=int(m.mat_texid[mat][m.mat_texid[mat]>=0][0]);w,h,nc=m.tex_width[tx],m.tex_height[tx],m.tex_nchannel[tx];im=m.tex_data[m.tex_adr[tx]:m.tex_adr[tx]+w*h*nc].reshape(h,w,nc)
      if m.mesh_texcoordadr[me]>=0:
        uv=m.mesh_texcoord[m.mesh_texcoordadr[me]:][m.mesh_facetexcoord[fa:fa+fn]].mean(1);fc=im[np.clip((uv[:,1]%1*h).astype(int),0,h-1),np.clip((uv[:,0]%1*w).astype(int),0,w-1),:3]/255.
    T=Q(m.geom_quat[g]);T[:3,3]=m.geom_pos[g];t.apply_transform(T)
    key=np.round(fc*(255 if tint else 24)).astype(int);
    for k in np.unique(key,axis=0):
      s=(key==k).all(1);u=trimesh.Trimesh(t.vertices,t.faces[s],process=True);u.merge_vertices();
      if len(u.faces)>3:G.append((int(m.geom_bodyid[g]),fc[s].mean(0),u))
  if len(G)>60: # join tiny colour patches per body
    J={}
    for b,c,u in G:J.setdefault((b,tuple(np.round(c*8).astype(int))),[]).append((c,u))
    G=[(b,np.mean([c for c,_ in v],0),trimesh.util.concatenate([u for _,u in v])) for (b,_),v in J.items()]
  tot=sum(len(t.faces) for *_,t in G);H=[]
  for b,c,t in G:
    w=trimesh.util.concatenate([x[2] for x in G if x[0]==b]);ray=RI(w);C=t.triangles_center;N=t.face_normals;seen=np.zeros(len(C),int);rs=np.random.default_rng(2)
    for _ in range(40):
      k=rs.normal(size=3);k/=np.linalg.norm(k);dd=np.where((N@k)[:,None]>0,k,-k);seen+=~ray.intersects_any(C+N*.0004,dd)
    t.update_faces(seen>=2);t.remove_unreferenced_vertices()
    if len(t.faces)>3:H.append((b,c,t))
  t2=sum(len(t.faces) for *_,t in H);out=[]
  for b,c,t in H:
    want=int(max(120,target*len(t.faces)/t2))
    if cluster:
      k=np.round(t.vertices/cluster).astype(int);_,inv=np.unique(k,axis=0,return_inverse=True);inv=inv.ravel();nv=np.zeros((inv.max()+1,3));np.add.at(nv,inv,t.vertices);nv/=np.bincount(inv)[:,None];f=inv[t.faces];f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]
      if len(f)<2:continue
      f=f[np.unique(np.sort(f,axis=1),axis=0,return_index=True)[1]];t=trimesh.Trimesh(nv,f,process=False)
    elif want<len(t.faces):
      v,f=fs.simplify(t.vertices.astype('f4'),t.faces.astype('i4'),1-want/len(t.faces),agg=5);t=trimesh.Trimesh(v,f,process=True)
    t.update_faces(t.nondegenerate_faces())
    if len(t.faces)>3:out.append((b,c,t))
  if wrap: # one clean skin per moving part, for robots seen in a crowd
    from skimage.measure import marching_cubes;from scipy import ndimage as nd
    J={};
    for b,c,u in G:J.setdefault(b,[]).append((c,u))
    out=[]
    for b,v in J.items():
      u=trimesh.util.concatenate([x for _,x in v]);p=u.sample(400000);lo=p.min(0)-wrap*5;g=np.zeros(np.ceil((p.max(0)+wrap*5-lo)/wrap).astype(int),bool);g[tuple(((p-lo)/wrap).astype(int).T)]=1
      g=nd.binary_fill_holes(nd.binary_closing(g,iterations=2));f=nd.gaussian_filter(g.astype('f4'),.8);vv,ff,_,_=marching_cubes(f,.5);vv=vv*wrap+lo+wrap/2;t=trimesh.Trimesh(vv,ff,process=True)
      if t.volume<0:t.invert()
      vv,ff=fs.simplify(t.vertices.astype('f4'),t.faces.astype('i4'),1-min(.999,target*(.3 if b==1 else .7/12)/len(t.faces)),agg=5);out.append((b,v[0][0],trimesh.Trimesh(vv,ff,process=True)))
  W=[]
  for b,c,t in out:
    X=np.eye(4);X[:3,:3]=d.xmat[b].reshape(3,3);X[:3,3]=d.xpos[b];q=t.copy();q.apply_transform(X);W.append(q)
  ray=RI(trimesh.util.concatenate(W));rs=np.random.default_rng(1);U=rs.normal(size=(72,3));U/=np.linalg.norm(U,axis=1)[:,None];blob=b'';meta=[]
  for b,c,t in out:
    P,N=crease(t,deg);key=np.round(np.hstack([P*20000,N*60])).astype('i4');_,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);P,N=P[ix],N[ix];inv=inv.ravel();Rm=d.xmat[b].reshape(3,3);WP=P@Rm.T+d.xpos[b];WN=N@Rm.T;occ=np.zeros(len(P));wt=np.zeros(len(P))
    for k in U:
      dd=np.where((WN@k)[:,None]>0,k,-k);cs=np.abs(WN@k);loc,ri,_=ray.intersects_location(WP+WN*.0006,dd,multiple_hits=False);ds=np.full(len(P),9.);ds[ri]=np.linalg.norm(loc-(WP+WN*.0006)[ri],axis=1);occ+=cs*np.clip(1-ds/.14,0,1);wt+=cs
    lo,hi=P.min(0),P.max(0);vb=np.zeros(len(P),dtype=[('p','<u2',3),('a','u1'),('x','u1'),('n','i1',3),('y','i1')]);vb['p']=np.round((P-lo)/(hi-lo+1e-9)*65535);vb['a']=np.round(np.clip(1-occ/wt,0,1)*255);vb['n']=np.round(N*127)
    big=len(P)>65535;ib=inv.astype('<u4' if big else '<u2').tobytes();ib+=b'\0'*(-len(ib)%4);meta.append(dict(b=m.body(b).name,c=np.round(c,3).tolist(),v=len(P),i=len(inv),w=4 if big else 2,o=len(blob),lo=lo.round(6).tolist(),s=(hi-lo).round(6).tolist()));blob+=vb.tobytes()+ib
  open(f'phys/{name}.mesh','wb').write(blob);json.dump(meta,open(f'phys/{name}.json','w'));print(name,sum(x['i']//3 for x in meta),'tris',len(meta),'parts',round(len(blob)/1e6,2),'MB',sorted({tuple(x['c']) for x in meta})[:14])
M='mujoco_menagerie/'
if __name__=='__main__':
  D=[0,0,.27]+[1,0,0,0]+[0,.9,-1.8]*4
  pack(M+'unitree_go1/go1.xml','go1',90000,qpos=D);pack(M+'unitree_go1/go1.xml','go1far',0,deg=60,qpos=D,cluster=.016)
  pack(M+'franka_emika_panda/panda.xml','panda',110000,qpos=[0,-.35,0,-2.2,0,1.9,.785,.02,.02])
  pack(M+'skydio_x2/x2.xml','x2',60000);pack(M+'skydio_x2/x2.xml','x2far',0,deg=60,cluster=.022)
