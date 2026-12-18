import sys, json, numpy as np, pandas as pd
comp=pd.read_csv(sys.argv[1],index_col=0); ids=comp.index.values
idx=pd.Series(np.arange(len(ids)),index=ids)
a=pd.read_csv(sys.argv[2],sep='\t',low_memory=False)
a=a[a.root_id.isin(idx.index)].copy(); a['i']=idx[a.root_id].values
m=json.load(open(sys.argv[3]+'/meta.json'))
def sided(mask):
    s=a[mask]
    return {'L':sorted(s[s.side=='left'].i.astype(int).tolist()),'R':sorted(s[s.side=='right'].i.astype(int).tolist())}
m['groups']['social']=sided(a.cell_sub_class=='pheromone')
m['groups']['cold']=sided(a.cell_sub_class.isin(['cold','cooling']))
m['groups']['heat']=sided(a.cell_sub_class.isin(['heating','evaporative_cooling']))
m['groups']['wind']=sided(a.cell_sub_class=='wind_gravity')
m['groups']['groom']=sided(a.cell_sub_class=='grooming')
for k in ['social','cold','heat','wind','groom']: print(k,{s:len(v) for s,v in m['groups'][k].items()})
json.dump(m,open(sys.argv[3]+'/meta.json','w'))
