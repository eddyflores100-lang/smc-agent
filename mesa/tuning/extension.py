"""Score only the new interval. This is separate from simulated Swissquote replays."""
import sys
from score import Path,pd,report,json
def short(r):
    a=r['filtered']
    return dict(eligible=r['total'],issued=r['issued'],n=a['n'],hits=a.get('hits'),constant=a.get('constant'),
                missing=a.get('missing'),ties=a.get('excludedTies'),paired=a.get('paired'),
                costBP=r['delayed'].get('avgNetBP'),all=r['all'].get('paired'))
if __name__=='__main__':
    folder=Path(sys.argv[1])
    results={}
    for k in ['60','30','Lag','Risk']:
        g=pd.read_csv(folder/f'test{k}.csv')
        start=pd.Timestamp('2026-11-01',tz='UTC').timestamp()
        stop=pd.Timestamp('2026-12-19',tz='UTC').timestamp()
        g=g[(g.slot>=start)&(g.end+90<stop)]
        if not g.slot.is_unique or len(g)<400:
            raise ValueError('Missing validation sample')
        results[k]=report(g)
        print('XAU LOCKED',k,json.dumps(short(results[k]),allow_nan=False),flush=True)
    (folder/'extension.json').write_text(json.dumps(results,allow_nan=False,indent=2)+'\n')
