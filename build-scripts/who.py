import sys, json, pandas as pd, numpy as np
comp=pd.read_csv(sys.argv[2],index_col=0); ids=comp.index.values
a=pd.read_csv(sys.argv[1],sep='\t',low_memory=False).set_index('root_id')
cnt=np.array(json.load(open(sys.argv[3])))
s=pd.DataFrame({'n':cnt},index=ids).join(a[['super_class','cell_class','cell_type']])
print(s.groupby('cell_class').n.sum().sort_values(ascending=False).head(15))
print(s.sort_values('n',ascending=False).head(15)[['n','cell_type','cell_class']])
print('neurons firing>0:',(s.n>0).sum(),' >50Hz:',(s.n>50).sum())
