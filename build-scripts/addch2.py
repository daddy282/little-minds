import sys, json, numpy as np, pandas as pd
comp=pd.read_csv(sys.argv[1],index_col=0); ids=comp.index.values
idx=pd.Series(np.arange(len(ids)),index=ids)
a=pd.read_csv(sys.argv[2],sep='\t',low_memory=False)
a=a[a.root_id.isin(idx.index)].copy(); a['i']=idx[a.root_id].values
m=json.load(open(sys.argv[3]+'/meta.json'))
def sided(mask):
    s=a[mask]
    return {'L':sorted(s[s.side=='left'].i.astype(int).tolist()),'R':sorted(s[s.side=='right'].i.astype(int).tolist())}
# the brain's whole output channel to the body
m['groups']['DN_all']=sided(a.super_class=='descending')
m['groups']['motor_all']=sided(a.super_class=='motor')
# feeding: proboscis motor neuron MN9 plus the other brain motor neurons
m['groups']['feed']=sided((a.cell_type=='CB0701')|(a.cell_class=='brain_motor_neuron'))
for k in ['DN_all','motor_all','feed']: print(k,{s:len(v) for s,v in m['groups'][k].items()})
json.dump(m,open(sys.argv[3]+'/meta.json','w'))
