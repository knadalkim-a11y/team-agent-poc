"""Reads what alignment_check.py measured and prints, for every screen, how far the rows are from shared lines.

For each window size: the spread (largest minus smallest) of the left edge of the state, of the place of the button
and of the fold over all rows; the vertical centres against the row; the left edges of the head; where the buttons
under an opened row sit. A spread of 0 means the rows stand on one line.

usage: python evals/artifacts/stage-list-20261130/alignment_report.py MEASURED.json
"""
import json,sys
d=json.load(open(sys.argv[1],encoding='utf-8'))
def spread(vals):
    vals=[v for v in vals if v is not None]
    return (round(max(vals)-min(vals),1),sorted(set(vals))) if vals else (0,[])
out={}
for name,m in d.items():
    rows=m['rows']; notes=[]
    if not rows:
        out[name]={'rows':0}; continue
    st=[r for r in rows if r['kind']=='stage']; jb=[r for r in rows if r['kind']=='job']
    wide=not m['narrow']
    rec={'rows':len(rows),'narrow':m['narrow'],'sideways':m['screen']['sideways']}
    if wide:
        rec['state.l']=spread([r['state']['l'] for r in rows]); rec['act.l']=spread([r['act']['l'] for r in rows]); rec['act.w']=spread([r['act']['w'] for r in rows])
        rec['fold.l']=spread([r['fold']['l'] for r in rows if r['fold']])
        rec['control']=spread([r['control']['l'] for r in rows if r['control']]),spread([r['control']['w'] for r in rows if r['control']])
        # vertical: state, control, fold against the row's centre
        rec['state.cy-row.cy']=spread([round(r['state']['cy']-r['row']['cy'],1) for r in rows])
        rec['control.cy-row.cy']=spread([round(r['control']['cy']-r['row']['cy'],1) for r in rows if r['control']])
        rec['fold.cy-row.cy']=spread([round(r['fold']['cy']-r['row']['cy'],1) for r in rows if r['fold']])
        rec['state_text.cy-control_text.cy']=spread([round(r['state_text']['first_cy']-r['control_text']['first_cy'],1) for r in rows if r['control'] and r['control_text'] and r['state_text']])
    else:
        rec['stage state.l-name.l']=spread([round(r['state']['l']-r['name_text']['l'],1) for r in st]); rec['job state.l-name.l']=spread([round(r['state']['l']-r['name_text']['l'],1) for r in jb])
        rec['control.l']=spread([r['control']['l'] for r in rows if r['control']]); rec['control.w']=spread([r['control']['w'] for r in rows if r['control']])
        rec['fold.l']=spread([r['fold']['l'] for r in rows if r['fold']])
        rec['stage fold.cy-number.cy']=spread([round(r['fold']['cy']-r['number']['cy'],1) for r in st if r['fold'] and r['name_text']['lines']==1])
        rec['job fold.cy-number.cy']=spread([round(r['fold']['cy']-r['number']['cy'],1) for r in jb if r['fold'] and r['name_text']['lines']==1])
        rec['state.cy-control.cy']=spread([round(r['state']['cy']-r['control']['cy'],1) for r in rows if r['control']])
    rec['state text.l']=spread([r['state_text']['l'] for r in jb if r['state_text']])
    rec['stage number.cy-name.first_cy']=spread([round(r['number']['cy']-r['name_text']['first_cy'],1) for r in st])
    rec['job number.cy-name.first_cy']=spread([round(r['number']['cy']-r['name_text']['first_cy'],1) for r in jb])
    rec['number_text.cy-number.cy']=spread([round(r['number_text']['first_cy']-r['number']['cy'],1) for r in rows if r['number_text']])
    rec['stage name.l']=spread([r['name_text']['l'] for r in st]); rec['job number.l']=spread([r['number']['l'] for r in jb]); rec['job name.l']=spread([r['name_text']['l'] for r in jb]); rec['desc.l']=spread([r['description']['l'] for r in jb if r['description']])
    rec['row.r-fold.r']=spread([round(r['row']['r']-r['fold']['r'],1) for r in rows if r['fold']])
    h=m['head']; rec['head lefts']=[h['title'] and h['title']['l'],h['purpose'] and h['purpose']['l'],h['scope'] and h['scope']['l'],m['tabs']['first'] and m['tabs']['first']['l'],m['summary'] and m['summary']['count'] and m['summary']['count']['l'],m['tree'] and m['tree']['l']]
    rec['head rights']=[h['more'] and h['more']['r'],m['tabs']['bar'] and m['tabs']['bar']['r'],m['summary'] and m['summary']['button'] and m['summary']['button']['r'],m['tree'] and m['tree']['r']]
    rec['name.r max vs state.l']=(max(r['name_text']['r'] for r in rows), min(r['state']['l'] for r in rows)) if wide else None
    u=m['unders']
    if u:
        rec['under record.l - job name.l']=spread([round(x['parts'][[p['what'] for p in x['parts']].index('p')]['text']['l']-jb[0]['name_text']['l'],1) for x in u])
        rec['under last.r - fold.r']=spread([round([p for p in x['parts'] if p['what']=='button.ew-text'][0]['text']['r']-rows[0]['fold']['r'],1) for x in u])
        acts=[(x['id'],[(p['word'],p['box']['l'],p['box']['r'],p['box']['h']) for p in x['parts'] if p['what'].startswith('button')]) for x in u]
        rec['under buttons']=acts
        rec['under parts cy spread']=[spread([p['text']['first_cy'] if p['text'] else p['box']['cy'] for p in x['parts'] if p['what'].startswith(('button')) ])[0] for x in u]
    out[name]=rec
for name,rec in out.items():
    print('\n==',name)
    for k,v in rec.items(): print('   ',k,':',v)
