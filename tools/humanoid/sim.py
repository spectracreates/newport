import zipfile,numpy as np,mujoco,json
z=zipfile.ZipFile('m.zip');r=lambda i,*s:np.frombuffer(z.read(f'policy_lstm_1/data/{i}'),'<f4').reshape(s)
W0,B0,W1,B1,Wi,Wh,Bi,Bh=r(2,32,64),r(3,32),r(4,12,32),r(5,12),r(6,256,47),r(7,256,64),r(8,256),r(9,256)
sg=lambda x:1/(1+np.exp(-x))
class Net:
  def __init__(s):s.h=np.zeros(64);s.c=np.zeros(64)
  def __call__(s,x):
    g=Wi@x+Bi+Wh@s.h+Bh;i,f,a,o=sg(g[:64]),sg(g[64:128]),np.tanh(g[128:192]),sg(g[192:])
    s.c=f*s.c+i*a;s.h=o*np.tanh(s.c);y=W0@s.h+B0;y=np.where(y>0,y,np.exp(np.minimum(y,0))-1);return W1@y+B1
kp=np.array([100,100,100,150,40,40]*2);kd=np.array([2,2,2,4,2,2]*2);q0=np.array([-.1,0,0,.3,-.2,0]*2)
def run(T,cmd,push=None):
  m=mujoco.MjModel.from_xml_path('unitree_rl_gym/resources/robots/g1_description/scene.xml');m.opt.timestep=.002;d=mujoco.MjData(m);net=Net();act=np.zeros(12);tgt=q0.copy();out=[]
  pel=m.body('pelvis').id
  for n in range(1,int(T/.002)+1):
    d.ctrl[:]=(tgt-d.qpos[7:])*kp-d.qvel[6:]*kd
    d.xfrc_applied[pel]=0
    if push and push[0]<n*.002<push[0]+push[1]:d.xfrc_applied[pel,:3]=push[2]
    mujoco.mj_step(m,d)
    if n%10==0:
      w,x,y,zz=d.qpos[3:7];g=[2*(-zz*x+w*y),-2*(zz*y+w*x),1-2*(w*w+zz*zz)];ph=(n*.002%.8)/.8
      c=np.array(cmd(n*.002) if callable(cmd) else cmd)*[2,2,.25]
      o=np.concatenate([d.qvel[3:6]*.25,g,c,d.qpos[7:]-q0,d.qvel[6:]*.05,act,[np.sin(2*np.pi*ph),np.cos(2*np.pi*ph)]]);act=net(o);tgt=act*.25+q0;out.append(d.qpos.copy())
  return np.array(out)
if __name__=='__main__':
  a=run(16,[.6,0,0]);print('walk h',a[-1,2],'x',a[-1,0],'yaw drift',2*np.arctan2(a[-1,6],a[-1,3]))
  S=400;P=40;best=min(((np.abs(a[S+k*P,7:]-a[S,7:]).sum(),k) for k in range(2,8)));print('loop',best)
  L=best[1]*P;w=a[S:S+L+1].copy();v=(w[-1,:2]-w[0,:2])/L;t=np.arange(L+1)/L
  yaw=2*np.arctan2(w[:,6],w[:,3]);
  for i in range(L+1):w[i,:2]-=w[0,:2]*0
  w[:,0]-=a[S,0]+np.arange(L+1)*v[0];w[:,1]-=a[S,1]+np.arange(L+1)*v[1]
  w-= (w[-1]-w[0])[None]*t[:,None];w=w[:-1]
  out={'fps':50,'walk':{'v':float(v[0]*50),'q':np.round(w,4).tolist()}}
  for f in (180,240,300,360):
    b=run(9,[.6,0,0],(5,.15,[0,f,0]));print('push',f,'min h',b[250:,2].min(),'end h',b[-1,2],'side',b[-1,1]-b[249,1]); 
    if b[250:,2].min()>.6:keep=b;F=f
  k=keep[245:245+175].copy();base=k[0,:2].copy();k[:,1]-=base[1];k[:,0]-=base[0]+np.arange(len(k))*v[0];out['shove']={'force':F,'q':np.round(k,4).tolist()}
  json.dump(out,open('motion.json','w'));print(len(w),len(k),F)
