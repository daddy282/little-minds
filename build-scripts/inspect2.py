import sys, pandas as pd
a=pd.read_csv(sys.argv[1],sep='\t',low_memory=False)
print(a.shape); print(list(a.columns))
print(a['super_class'].value_counts())
m=pd.read_csv(sys.argv[2],index_col=0)
ids=set(m.index)
for col in ['root_id','root_783'] :
    if col in a: print(col, a[col].isin(ids).mean())
pd.set_option('display.width',250); pd.set_option('display.max_columns',30)
print(a[a.super_class=='sensory'][['cell_class','cell_sub_class']].value_counts().head(40))
d=a[a.super_class=='descending']
print(d['cell_type'].value_counts().head(5))
for t in ['DNa01','DNa02','DNp01','DNp09','MDN','DNg12','DNb05','DNa03','DNp15','DNg13','DNb06','oDN1','DNp02','DNp11','DNp42']:
    s=a[(a.cell_type==t)|(a.hemibrain_type==t)]
    print(t, len(s), s['side'].tolist(), s['super_class'].tolist()[:3])
for k in ['P9','MN9','BPN','oviDN','Giant']:
    s=a[a.cell_type.astype(str).str.contains(k)|a.hemibrain_type.astype(str).str.contains(k)]
    print(k, s[['cell_type','hemibrain_type','side','super_class']].head(8).to_string())
