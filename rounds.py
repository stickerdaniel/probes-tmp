import json,glob,sys
for f in sorted(glob.glob(sys.argv[1]+'/**/*.json',recursive=True)):
    r=json.load(open(f)); print('##',f.split('/')[-1])
    for x in r:
        if 'row' in x:
            busy=[c['at'] for c in x['ipc'] if 'busy' in str(c.get('text'))]
            print(' ',x['row'],x['round'],'clicks',x['clicks'],'front',x['inFront'],'starts',x['starts'],'pres',x['presents'],'win',x.get('windows'),'br',x.get('browsers'),'tabs',x['tabs'],'busy',len(busy),'opens',sum(c['command']=='rpc_open' for c in x['ipc']),'app',len(x['appAllowed']),'third',x['third'],x['title'][:32] if x['title'] else None)
        elif 'missing' in x: print('  MISSING',x['missing'],json.dumps(x['page'])[:300])
        elif 'note' in x: print('  NOTE',x['note'],[c.get('text') for c in x['ipc'] if c.get('outcome')!='ok'])
