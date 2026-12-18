import sys, json, gzip, numpy as np, pandas as pd
con_p, comp_p, ann_p, out = sys.argv[1:5]
comp = pd.read_csv(comp_p, index_col=0); ids = comp.index.values; N=len(ids)
idx = pd.Series(np.arange(N), index=ids)
c = pd.read_parquet(con_p, columns=['Presynaptic_Index','Postsynaptic_Index','Excitatory x Connectivity'])
pre=c.Presynaptic_Index.values.astype(np.int64); post=c.Postsynaptic_Index.values.astype(np.int64); w=c['Excitatory x Connectivity'].values.astype(np.int64)
o=np.lexsort((post,pre)); pre,post,w=pre[o],post[o],w[o]
counts=np.bincount(pre,minlength=N)
offs=np.zeros(N+1,np.int64); offs[1:]=np.cumsum(counts)
# deltas of post within row
d=post.copy(); first=np.zeros(len(post),bool); first[offs[:-1][counts>0]]=True
d[~first]=post[~first]-post[np.where(~first)[0]-1]
assert (d>=0).all()
zz=np.where(w>=0, 2*w, -2*w-1)
def varint(arr):
    arr=arr.astype(np.int64)
    # vectorized varint: max 3 bytes for <2^21
    assert arr.max() < (1<<21)
    b0=(arr & 0x7f); n1=arr>>7; b1=(n1&0x7f); n2=n1>>7
    l=np.where(arr<128,1,np.where(arr<16384,2,3))
    res=np.zeros((len(arr),3),np.uint8)
    res[:,0]=b0 | np.where(l>1,0x80,0)
    res[:,1]=b1 | np.where(l>2,0x80,0)
    res[:,2]=n2
    mask=np.zeros((len(arr),3),bool); mask[:,0]=True; mask[:,1]=l>1; mask[:,2]=l>2
    return res[mask].tobytes()
# streams: counts (varint), post deltas, zigzag weights — separate streams compress better
blob = varint(counts)+b''
s1=varint(d); s2=varint(zz)
hdr=np.array([N,len(post),len(blob),len(s1),len(s2)],np.uint32).tobytes()
raw=hdr+blob+s1+s2
gz=gzip.compress(raw,9)
open(out+'/connectome.bin','wb').write(gz)
print('N',N,'conns',len(post),'raw MB',len(raw)/1e6,'gz MB',len(gz)/1e6)
# annotations
a=pd.read_csv(ann_p,sep='\t',low_memory=False)
a=a[a.root_id.isin(idx.index)].copy(); a['i']=idx[a.root_id].values
def grp(mask): return sorted(a[mask].i.astype(int).tolist())
def sided(mask):
    return {'L':grp(mask&(a.side=='left')),'R':grp(mask&(a.side=='right'))}
G={}
G['sugar']=sided(a.cell_sub_class.isin(['sugar','sugar/low_salt']))
G['bitter']=sided(a.cell_sub_class=='bitter')
G['water']=sided(a.cell_sub_class=='water')
G['food_odor']=sided(a.cell_type.isin(['ORN_DM1','ORN_DM4','ORN_VA2','ORN_DM2']))   # vinegar/fruit-ester receptors
G['danger_odor']=sided(a.cell_type.isin(['ORN_DA2','ORN_V']))                    # geosmin + CO2: innately aversive
G['touch']=sided(a.cell_sub_class=='head bristle')
G['light']=sided(a.cell_type.isin(['R7','R8']))
G['fwd']=sided(a.cell_type.isin(['DNp09','P9']))
G['turn']=sided(a.cell_type.isin(['DNa01','DNa02']))
G['back']=sided(a.cell_type=='MDN')
G['escape']=sided(a.cell_type=='DNp01')
G['feed']=sided(a.cell_type=='CB0701')
G['KC']=grp(a.cell_class=='Kenyon_Cell'); G['MBON']=grp(a.cell_class=='MBON')
G['PAM']=grp(a.cell_type.astype(str).str.startswith('PAM')); G['PPL1']=grp(a.cell_type.astype(str).str.startswith('PPL1'))
for k,v in G.items(): print(k, {kk:len(vv) for kk,vv in v.items()} if isinstance(v,dict) else len(v))
# per-neuron class code + 2D position (front view x,y) for brain display
classes=['optic','central','sensory','visual_projection','ascending','descending','sensory_ascending','visual_centrifugal','motor','endocrine']
code=np.full(N,255,np.uint8); px=np.zeros(N,np.int16); py=np.zeros(N,np.int16)
cmap={k:i for i,k in enumerate(classes)}
code[a.i.values]=a.super_class.map(cmap).fillna(255).astype(np.uint8).values
x=a.pos_x.values.astype(float); y=a.pos_y.values.astype(float)
# normalise to 0..1000
def norm(v): lo,hi=np.percentile(v,0.5),np.percentile(v,99.5); return np.clip((v-lo)/(hi-lo)*1000,0,1000)
px[a.i.values]=norm(x).astype(np.int16); py[a.i.values]=norm(y).astype(np.int16)
nb=gzip.compress(code.tobytes()+px.tobytes()+py.tobytes(),9)
open(out+'/neurons.bin','wb').write(nb); print('neurons gz MB',len(nb)/1e6)
json.dump({'N':int(N),'classes':classes,'groups':G},open(out+'/meta.json','w'))
