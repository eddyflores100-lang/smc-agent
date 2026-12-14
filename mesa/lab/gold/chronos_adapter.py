"""Optional local-only adapter for Amazon Chronos-2. No orders or remote API."""
from pathlib import Path
def load_local(model_dir):
    p=Path(model_dir).resolve()
    if not p.is_dir() or not (p/'config.json').is_file() or not list(p.glob('*.safetensors')):
        raise ValueError('A local immutable Chronos-2 model directory with safetensors is required')
    from chronos import Chronos2Pipeline
    return Chronos2Pipeline.from_pretrained(str(p),device_map='cpu',local_files_only=True,use_safetensors=True)
def quantiles(model,frame,cutoff):
    import pandas as pd
    names={'id','timestamp','target'}
    if not names<=set(frame.columns):raise ValueError('Missing id, timestamp, or target')
    f=frame.copy()
    f['timestamp']=pd.to_datetime(f['timestamp'],utc=True)
    t=pd.Timestamp(cutoff)
    if t.tzinfo is None:raise ValueError('Cutoff must include timezone')
    if f.empty or f.timestamp.max()>=t or f.duplicated(['id','timestamp']).any():
        raise ValueError('Context includes the prediction hour or duplicate/empty records')
    if any(not (g.timestamp.sort_values().diff().dropna()==pd.Timedelta(hours=1)).all()
           or t-g.timestamp.max()!=pd.Timedelta(hours=1) for _,g in f.groupby('id')):
        raise ValueError('Expected uninterrupted hourly context ending one hour before cutoff')
    return model.predict_df(f.sort_values(['id','timestamp']),prediction_length=1,
                          quantile_levels=[.1,.5,.9],id_column='id',
                          timestamp_column='timestamp',target='target')
