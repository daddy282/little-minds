import sys, pandas as pd, numpy as np
a=pd.read_csv(sys.argv[1],sep='\t',low_memory=False)
print(a.cell_class.value_counts().head(40).to_dict())
for k in ['Kenyon_Cell','MBON','DAN']:
    s=a[a.cell_class==k]; print(k,len(s), s.cell_type.value_counts().head(12).to_dict())
print(a[a.cell_type.astype(str).str.startswith('PAM')].shape, a[a.cell_type.astype(str).str.startswith('PPL1')].shape)
