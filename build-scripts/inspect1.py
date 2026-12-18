import sys, pandas as pd, numpy as np
con, comp = sys.argv[1], sys.argv[2]
c=pd.read_parquet(con); print(c.shape); print(c.head()); print(c.dtypes)
w=c['Excitatory x Connectivity'].values
print('w range',w.min(),w.max(),'abs<=127',(np.abs(w)<=127).mean(),'neg frac',(w<0).mean())
print('syn total',np.abs(w).sum())
for t in [1,2,3,5]: print(t,(np.abs(w)>=t).sum())
m=pd.read_csv(comp,index_col=0); print(m.shape); print(m.head())
