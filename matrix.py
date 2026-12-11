import json,os
suite=os.environ['SUITE'];target=os.environ['SELECT'];cells=[]
for label in ('ubuntu-24.04','ubuntu-24.04-arm','macos-15','windows-2025'):
 if target not in ('all',label):continue
 for task,count in [('timing',1),('idle',4),('policy',1 if label=='macos-15' else 0)]:
  if suite=='platform-checks':
   if (task,label) not in [('idle','windows-2025'),('policy','macos-15')]:continue
  elif suite not in ('full',task):continue
  for i in range(count):cells.append(dict(os=label,suite=task,shard=i))
assert cells
with open(os.environ['GITHUB_OUTPUT'],'a') as f:print('cases='+json.dumps(dict(include=cells),separators=(',',':')),file=f)
