import sys, json, gzip, numpy as np, pandas as pd
comp=pd.read_csv(sys.argv[1],index_col=0); ids=comp.index.values; N=len(ids)
idx=pd.Series(np.arange(N),index=ids)
a=pd.read_csv(sys.argv[2],sep='\t',low_memory=False)
a=a[a.root_id.isin(idx.index)].copy(); a['i']=idx[a.root_id].values
classes=['optic','central','sensory','visual_projection','ascending','descending',
         'sensory_ascending','visual_centrifugal','motor','endocrine']
cmap={k:i for i,k in enumerate(classes)}
code=np.full(N,255,np.uint8)
code[a.i.values]=a.super_class.map(cmap).fillna(255).astype(np.uint8).values
def norm(v):
    lo,hi=np.percentile(v,0.5),np.percentile(v,99.5)
    return np.clip((v-lo)/(hi-lo)*2000-1000,-1000,1000)
P=np.zeros((N,3),np.int16)
P[a.i.values,0]=norm(a.pos_x.values.astype(float)).astype(np.int16)
P[a.i.values,1]=norm(a.pos_y.values.astype(float)).astype(np.int16)
P[a.i.values,2]=norm(a.pos_z.values.astype(float)).astype(np.int16)
raw=code.tobytes()+P[:,0].copy().tobytes()+P[:,1].copy().tobytes()+P[:,2].copy().tobytes()
gz=gzip.compress(raw,9)
open(sys.argv[3]+'/neurons.bin','wb').write(gz)
print('N',N,'bytes',len(gz),'x range',P[:,0].min(),P[:,0].max(),'z range',P[:,2].min(),P[:,2].max())
