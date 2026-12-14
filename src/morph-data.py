from pathlib import Path
import openpyxl,json,re
w=openpyxl.load_workbook('MorphoLEX_en.xlsx',read_only=True)
d={}
for n in w.sheetnames[1:33]:
 if not re.match(r'^\d-\d-\d$',n):continue
 rows=w[n].iter_rows(values_only=True,max_col=10)
 hd=list(next(rows))
 if 'Word' not in hd or 'MorphoLexSegm' not in hd:continue
 a,b=hd.index('Word'),hd.index('MorphoLexSegm')
 for row in rows:
  if not row[a] or not row[b]:continue
  d[str(row[a]).lower()]=str(row[b])
Path('morph-stage.json').write_text(json.dumps(d),encoding='utf8')
print(len(d))