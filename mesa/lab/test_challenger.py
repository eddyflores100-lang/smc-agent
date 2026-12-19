"""Perturb unseen prices and labels. Earlier estimates and fitted weights must not change."""
import numpy as np
from challenger import fit_trial, describe

rng = np.random.default_rng(72)
seq = rng.normal(size=(1200, 8, 10)).astype("float32")
returns = rng.normal(size=1200)*.001
times = np.arange(1200)*3600
base = np.full(300,.55)
before, a = fit_trial(seq,returns,900,times,base,3)
returns[899:] *= -1
seq[1100:] *= -1
after, b = fit_trial(seq,returns,900,times,base,3)
assert before["params"] == after["params"]
for expert in a:
    np.testing.assert_array_equal(a[expert][:200], b[expert][:200])
ties = describe(np.full(10,.41),np.array([-1]*7+[1]*2+[0]))
assert ties["balanced"] == .5 and ties["n"] == 9 and ties["upCalls"] == 0
print("Validation boundaries and majority-only predictions verified")
