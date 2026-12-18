import sys, pandas as pd
a=pd.read_csv(sys.argv[1],sep='\t',low_memory=False)
pd.set_option('display.width',250)
mo=a[a.super_class=='motor']; print(mo.cell_type.value_counts().head(60).to_dict())
for rid in [720575940660219265,720575940618238523]:
    print(rid, a[a.root_id==rid][['cell_type','side','super_class']].to_dict('records'))
o=a[a.cell_class=='olfactory']; print(len(o)); print(o.cell_type.value_counts().head(60).to_dict())
for t in ['ORN_DM1','ORN_DM4','ORN_VA2','ORN_DA2','ORN_V','ORN_DL5','ORN_VM2']:
    s=a[a.cell_type==t]; print(t,len(s),s.side.value_counts().to_dict())
ph=a[a.cell_type.astype(str).str.match(r'^R\d')]; print(ph.cell_type.value_counts().to_dict(), ph.super_class.value_counts().to_dict())
print(a[a.cell_sub_class=='ocellar'].cell_type.value_counts().head().to_dict())
print(a[a.cell_class=='gustatory'].groupby(['cell_sub_class','side']).size().to_dict())
print(a[a.cell_sub_class=='head bristle'].side.value_counts().to_dict())
print(a[a.cell_type.isin(['LPLC2','LC4'])].groupby(['cell_type','side']).size().to_dict())
