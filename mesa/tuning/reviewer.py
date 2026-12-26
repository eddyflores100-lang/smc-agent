"""Predict errors of the fixed technical proposal, using only observations at the origin."""
from fit import (Path, StandardScaler, LogisticRegression, np, json, load, cutoff, FIELDS,
                 pack_linear, argparse)
from delay import delayed_frame


def inputs(d):
    a = d[FIELDS].to_numpy()
    t = d.refP.to_numpy() - .5
    side = np.sign(t)
    # Session, risk, relative spread, normalized moves in the proposed direction.
    return np.column_stack([np.abs(t)*30, side, a[:,:36], a[:,[45,46,49,50,53,54,55,56,57,58,59,60,61,62]],
        np.abs(a[:,36:43]), side[:,None]*a[:,[36,37,38,39,40,41,42,43,44,47,48,51,52]],
        np.abs(t[:,None])*a[:,[55,56,58,59,60]]*30])


def tune(d):
    f=delayed_frame(d)
    # The technical direction was learned before 2022 and is not re-estimated here.
    learn=f[(f.slot>=cutoff(2022)) & (f.end+90<cutoff(2024)) & f.y.notna() &
            f.y.ne(0) & f.refSide.ne(0)]
    cal=f[(f.slot>=cutoff(2024)) & (f.end+90<cutoff(2025))]
    assert learn.end.max()+90 < cal.slot.min() and cal.end.max()+90 < cutoff(2025)
    scale=StandardScaler().fit(inputs(learn))
    z=scale.transform(inputs(learn)).clip(-4,4)
    model=LogisticRegression(C=.00018,max_iter=300).fit(z,learn.refSide.eq(learn.y))

    def quality(a):
        return model.predict_proba(scale.transform(inputs(a)).clip(-4,4))[:,1]

    threshold=float(np.quantile(quality(cal),.9))
    config=dict(version='xau-risk-1',minutes=60,delay=5,cut=threshold,
                n=len(learn),latest=int(learn.end.max()),gateN=len(cal),gateLast=int(cal.end.max()),
                center=scale.mean_.tolist(),scale=scale.scale_.tolist(),**pack_linear(model))

    def apply(x):
        a=delayed_frame(x)
        q=quality(a)
        # The reviewer can reject, but cannot invert the proposed side.
        return a.assign(prob=np.where(a.refSide.gt(0),q,1-q),side=a.refSide,edge=q,flat=0.,
                        selected=(q>=threshold)&a.refSide.ne(0))
    return config,apply


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('input',type=Path)
    p.add_argument('output',type=Path)
    args=p.parse_args()
    x=load(args.input,60)
    model,run=tune(x)
    out=run(x[x.slot>=cutoff(2025)])
    out.drop(columns=FIELDS).to_csv(args.output/'testRisk.csv',index=False)
    (args.output/'risk.mjs').write_text('export default '+json.dumps(model,separators=(',',':'),allow_nan=False)+'\n')
