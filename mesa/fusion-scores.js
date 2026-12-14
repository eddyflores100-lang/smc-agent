// Frozen historical study. See FUSION.md for timings and assumptions.
export const run=49381606541
export const hourlyRun=49383271185
export const scores={
  "SPOT": {
    "schema": 1,
    "name": "SPOT",
    "sha": "9e78d0ed10508145f8269ae58eee2c82c77d3df4",
    "made": 1797279267,
    "first": "2024-01-02",
    "last": "2026-09-30",
    "sources": {
      "USD": 4206,
      "WTI": 4206,
      "SP": 4206,
      "VIX": 4206,
      "TNX": 4206,
      "IRX": 4202,
      "DFII10": 4206,
      "T10Y2Y": 4206,
      "DGS10": 4206,
      "COTXAUUSD": 4206,
      "GPR": 4206
    },
    "training": 3520,
    "horizon": "1d",
    "rows": 686,
    "missing": 0,
    "flat": 0,
    "all": {
      "n": 686,
      "hits": 375,
      "up": 378,
      "rate": 0.5466472,
      "brier": 0.2476611,
      "majority": 378,
      "oldPrice": 373,
      "oldProb": 378
    },
    "price": {
      "mae": 36.0090755,
      "same": 36.1129155,
      "old": 35.9436326
    },
    "interval": [
      0.5131195,
      0.5801749
    ],
    "liftVsUp": [
      -0.0357507,
      0.0262391
    ],
    "selected": {
      "n": 161,
      "hits": 94,
      "up": 93,
      "rate": 0.5838509,
      "brier": 0.2441446,
      "majority": 93,
      "oldPrice": 93,
      "oldProb": 93
    },
    "threshold": 0.0448395,
    "over70": {
      "n": 0,
      "hits": 0,
      "up": 0,
      "rate": null
    },
    "drifts": 0,
    "annual": {
      "2024": {
        "all": {
          "n": 250,
          "hits": 141,
          "up": 137,
          "rate": 0.564,
          "brier": 0.2480225,
          "majority": 137,
          "oldPrice": 137,
          "oldProb": 137
        },
        "selected": {
          "n": 22,
          "hits": 11,
          "up": 12,
          "rate": 0.5,
          "brier": 0.2554345,
          "majority": 12,
          "oldPrice": 12,
          "oldProb": 12
        },
        "price": {
          "mae": 17.903209,
          "same": 17.964444,
          "old": 17.880282
        }
      },
      "2025": {
        "all": {
          "n": 249,
          "hits": 142,
          "up": 144,
          "rate": 0.5702811,
          "brier": 0.2443292,
          "majority": 144,
          "oldPrice": 144,
          "oldProb": 144
        },
        "selected": {
          "n": 67,
          "hits": 42,
          "up": 40,
          "rate": 0.6268657,
          "brier": 0.2346005,
          "majority": 40,
          "oldPrice": 40,
          "oldProb": 40
        },
        "price": {
          "mae": 31.9437351,
          "same": 32.1866124,
          "old": 31.9384941
        }
      },
      "2026": {
        "all": {
          "n": 187,
          "hits": 92,
          "up": 97,
          "rate": 0.4919786,
          "brier": 0.2516145,
          "majority": 97,
          "oldPrice": 92,
          "oldProb": 97
        },
        "selected": {
          "n": 72,
          "hits": 41,
          "up": 41,
          "rate": 0.5694444,
          "brier": 0.2495763,
          "majority": 41,
          "oldPrice": 41,
          "oldProb": 41
        },
        "price": {
          "mae": 65.6279867,
          "same": 65.6036497,
          "old": 65.4255423
        }
      }
    },
    "experts": {
      "CatBoost": {
        "hits": 381,
        "brier": 0.2470761,
        "weight": 0.2408427
      },
      "MiniRocket": {
        "hits": 350,
        "brier": 0.2504342,
        "weight": 0.0853809
      },
      "ExtraTrees": {
        "hits": 371,
        "brier": 0.2470846,
        "weight": 0.2138158
      },
      "Logit": {
        "hits": 363,
        "brier": 0.2484087,
        "weight": 0.1509717
      },
      "KNN": {
        "hits": 360,
        "brier": 0.2493858,
        "weight": 0.1547234
      },
      "Prior": {
        "hits": 378,
        "brier": 0.248768,
        "weight": 0.1542655
      },
      "pool": {
        "hits": 380,
        "brier": 0.2478035,
        "weight": null
      },
      "stack": {
        "hits": 379,
        "brier": 0.2480901,
        "weight": null
      }
    },
    "example": {
      "origin": "2024-01-26",
      "day": "2024-01-29",
      "p": 0.491996,
      "forecast": 2018.3157454,
      "actual": 2033.195,
      "previous": 2018.9256783,
      "selected": false
    },
    "traceHash": "e3004974fdd9e93b49538b5418cd50e7d0e259b6cce28e2120d4fa220a5707e1"
  },
  "SPOT4H": {
    "schema": 1,
    "name": "SPOT4H",
    "sha": "9e78d0ed10508145f8269ae58eee2c82c77d3df4",
    "made": 1797279297,
    "first": "2024-01-02",
    "last": "2026-09-30",
    "sources": {
      "USD": 4206,
      "WTI": 4206,
      "SP": 4206,
      "VIX": 4206,
      "TNX": 4206,
      "IRX": 4202,
      "DFII10": 4206,
      "T10Y2Y": 4206,
      "DGS10": 4206,
      "COTXAUUSD": 4206,
      "GPR": 4206
    },
    "training": 14459,
    "horizon": "4h",
    "rows": 2837,
    "missing": 3,
    "flat": 0,
    "all": {
      "n": 2837,
      "hits": 1458,
      "up": 1501,
      "rate": 0.5139232,
      "brier": 0.2501771,
      "majority": 1501,
      "oldPrice": null,
      "oldProb": null
    },
    "price": {
      "mae": 12.8870336,
      "same": 12.8821789,
      "old": null
    },
    "interval": [
      0.493479,
      0.5333098
    ],
    "liftVsUp": [
      -0.034896,
      0.0024674
    ],
    "selected": {
      "n": 902,
      "hits": 473,
      "up": 477,
      "rate": 0.5243902,
      "brier": 0.250119,
      "majority": 477,
      "oldPrice": null,
      "oldProb": null
    },
    "threshold": 0.0258692,
    "over70": {
      "n": 0,
      "hits": 0,
      "up": 0,
      "rate": null
    },
    "drifts": 0,
    "annual": {
      "2024": {
        "all": {
          "n": 1036,
          "hits": 516,
          "up": 553,
          "rate": 0.4980695,
          "brier": 0.2509376,
          "majority": 553,
          "oldPrice": null,
          "oldProb": null
        },
        "selected": {
          "n": 90,
          "hits": 39,
          "up": 43,
          "rate": 0.4333333,
          "brier": 0.2555492,
          "majority": 43,
          "oldPrice": null,
          "oldProb": null
        },
        "price": {
          "mae": 6.6583293,
          "same": 6.6524735,
          "old": null
        }
      },
      "2025": {
        "all": {
          "n": 1032,
          "hits": 561,
          "up": 573,
          "rate": 0.5436047,
          "brier": 0.2482501,
          "majority": 573,
          "oldPrice": null,
          "oldProb": null
        },
        "selected": {
          "n": 510,
          "hits": 286,
          "up": 286,
          "rate": 0.5607843,
          "brier": 0.2473942,
          "majority": 286,
          "oldPrice": null,
          "oldProb": null
        },
        "price": {
          "mae": 11.8298802,
          "same": 11.8572437,
          "old": null
        }
      },
      "2026": {
        "all": {
          "n": 769,
          "hits": 381,
          "up": 375,
          "rate": 0.4954486,
          "brier": 0.2517387,
          "majority": 375,
          "oldPrice": null,
          "oldProb": null
        },
        "selected": {
          "n": 302,
          "hits": 148,
          "up": 148,
          "rate": 0.4900662,
          "brier": 0.2531021,
          "majority": 148,
          "oldPrice": null,
          "oldProb": null
        },
        "price": {
          "mae": 22.6970725,
          "same": 22.6503296,
          "old": null
        }
      }
    },
    "experts": {
      "CatBoost": {
        "hits": 1443,
        "brier": 0.2498097,
        "weight": 0.1988715
      },
      "MiniRocket": {
        "hits": 1449,
        "brier": 0.2516217,
        "weight": 0.1037288
      },
      "ExtraTrees": {
        "hits": 1476,
        "brier": 0.2498116,
        "weight": 0.2041179
      },
      "Logit": {
        "hits": 1446,
        "brier": 0.2507299,
        "weight": 0.1450893
      },
      "KNN": {
        "hits": 1446,
        "brier": 0.2519784,
        "weight": 0.1281572
      },
      "Prior": {
        "hits": 1501,
        "brier": 0.2495308,
        "weight": 0.2200353
      },
      "pool": {
        "hits": 1462,
        "brier": 0.2498439,
        "weight": null
      },
      "stack": {
        "hits": 1457,
        "brier": 0.2509802,
        "weight": null
      }
    },
    "simulation": {
      "n": 902,
      "win": 444,
      "sumBP": -2683.6612066,
      "averageBP": -2.9752342
    },
    "traceHash": "c9a65451a6030db90b4d2b48fcc4338efaef0d65ede3b42db57b2ea28ca8dd9a"
  },
  "XAUUSD": {
    "schema": 1,
    "name": "XAUUSD",
    "sha": "9e78d0ed10508145f8269ae58eee2c82c77d3df4",
    "made": 1797279181,
    "first": "2024-01-02",
    "last": "2026-09-30",
    "sources": {
      "USD": 6596,
      "WTI": 6597,
      "SP": 6596,
      "VIX": 6596,
      "TNX": 6596,
      "IRX": 6592,
      "DFII10": 6014,
      "T10Y2Y": 6597,
      "DGS10": 6597,
      "COTXAUUSD": 6597,
      "GPR": 6597
    },
    "training": 5855,
    "horizon": "1d",
    "rows": 691,
    "missing": 0,
    "flat": 2,
    "all": {
      "n": 689,
      "hits": 392,
      "up": 388,
      "rate": 0.5689405,
      "brier": 0.2466182,
      "majority": 388,
      "oldPrice": 388,
      "oldProb": 388
    },
    "price": {
      "mae": 35.9632238,
      "same": 36.1251908,
      "old": 35.9421325
    },
    "interval": [
      0.5312046,
      0.6066763
    ],
    "liftVsUp": [
      -0.0087083,
      0.0217707
    ],
    "selected": {
      "n": 221,
      "hits": 128,
      "up": 128,
      "rate": 0.5791855,
      "brier": 0.2445231,
      "majority": 128,
      "oldPrice": 128,
      "oldProb": 128
    },
    "threshold": 0.0517481,
    "over70": {
      "n": 0,
      "hits": 0,
      "up": 0,
      "rate": null
    },
    "drifts": 0,
    "annual": {
      "2024": {
        "all": {
          "n": 252,
          "hits": 147,
          "up": 144,
          "rate": 0.5833333,
          "brier": 0.2455663,
          "majority": 144,
          "oldPrice": 144,
          "oldProb": 144
        },
        "selected": {
          "n": 19,
          "hits": 12,
          "up": 12,
          "rate": 0.6315789,
          "brier": 0.2332594,
          "majority": 12,
          "oldPrice": 12,
          "oldProb": 12
        },
        "price": {
          "mae": 17.9109858,
          "same": 18.0381014,
          "old": 17.8697094
        }
      },
      "2025": {
        "all": {
          "n": 251,
          "hits": 148,
          "up": 149,
          "rate": 0.5896414,
          "brier": 0.2428569,
          "majority": 149,
          "oldPrice": 149,
          "oldProb": 149
        },
        "selected": {
          "n": 114,
          "hits": 73,
          "up": 73,
          "rate": 0.6403509,
          "brier": 0.2360464,
          "majority": 73,
          "oldPrice": 73,
          "oldProb": 73
        },
        "price": {
          "mae": 33.83861,
          "same": 34.2440573,
          "old": 33.8469484
        }
      },
      "2026": {
        "all": {
          "n": 186,
          "hits": 97,
          "up": 95,
          "rate": 0.5215054,
          "brier": 0.2531193,
          "majority": 95,
          "oldPrice": 95,
          "oldProb": 95
        },
        "selected": {
          "n": 88,
          "hits": 43,
          "up": 43,
          "rate": 0.4886364,
          "brier": 0.2579361,
          "majority": 43,
          "oldPrice": 43,
          "oldProb": 43
        },
        "price": {
          "mae": 63.15342,
          "same": 63.0342397,
          "old": 63.1198704
        }
      }
    },
    "experts": {
      "CatBoost": {
        "hits": 382,
        "brier": 0.246905,
        "weight": 0.1713601
      },
      "MiniRocket": {
        "hits": 368,
        "brier": 0.2495349,
        "weight": 0.1756872
      },
      "ExtraTrees": {
        "hits": 382,
        "brier": 0.2478138,
        "weight": 0.1724381
      },
      "Logit": {
        "hits": 376,
        "brier": 0.2480111,
        "weight": 0.1429799
      },
      "KNN": {
        "hits": 384,
        "brier": 0.248019,
        "weight": 0.1785558
      },
      "Prior": {
        "hits": 388,
        "brier": 0.2484409,
        "weight": 0.1589788
      },
      "pool": {
        "hits": 384,
        "brier": 0.2474922,
        "weight": null
      },
      "stack": {
        "hits": 389,
        "brier": 0.2463495,
        "weight": null
      }
    },
    "example": {
      "origin": "2024-01-26",
      "day": "2024-01-29",
      "p": 0.5174659,
      "forecast": 2017.6098587,
      "actual": 2025.4000244,
      "previous": 2018.1327324,
      "selected": false
    },
    "extension": {
      "all": {
        "n": 51,
        "hits": 23,
        "up": 24,
        "rate": 0.4509804,
        "brier": 0.255622,
        "majority": 24,
        "oldPrice": 22,
        "oldProb": 24
      },
      "selected": {
        "n": 5,
        "hits": 2,
        "up": 2,
        "rate": 0.4,
        "brier": 0.2625734,
        "majority": 2,
        "oldPrice": 2,
        "oldProb": 2
      },
      "last": "2026-12-11"
    },
    "traceHash": "da0223601cf998aae4c3f67640481100d77d194065ad472792f1da6bc81b442f"
  },
  "BTCUSD": {
    "schema": 1,
    "name": "BTCUSD",
    "sha": "9e78d0ed10508145f8269ae58eee2c82c77d3df4",
    "made": 1797279247,
    "first": "2024-01-01",
    "last": "2026-09-30",
    "sources": {
      "USD": 4471,
      "WTI": 4471,
      "SP": 4471,
      "VIX": 4471,
      "TNX": 4471,
      "IRX": 4465,
      "DFII10": 4471,
      "T10Y2Y": 4471,
      "DGS10": 4471,
      "COTBTCUSD": 3162,
      "GPR": 4471
    },
    "training": 3393,
    "horizon": "1d",
    "rows": 1004,
    "missing": 0,
    "flat": 0,
    "all": {
      "n": 1004,
      "hits": 513,
      "up": 505,
      "rate": 0.5109562,
      "brier": 0.2502621,
      "majority": 505,
      "oldPrice": 510,
      "oldProb": 504
    },
    "price": {
      "mae": 1376.1616391,
      "same": 1375.7831253,
      "old": 1379.288723
    },
    "interval": [
      0.4850598,
      0.5358566
    ],
    "liftVsUp": [
      -0.0219124,
      0.0358566
    ],
    "selected": {
      "n": 5,
      "hits": 3,
      "up": 3,
      "rate": 0.6,
      "brier": 0.2407515,
      "majority": 3,
      "oldPrice": 3,
      "oldProb": 3
    },
    "threshold": 0.0542137,
    "over70": {
      "n": 0,
      "hits": 0,
      "up": 0,
      "rate": null
    },
    "drifts": 0,
    "annual": {
      "2024": {
        "all": {
          "n": 366,
          "hits": 191,
          "up": 191,
          "rate": 0.5218579,
          "brier": 0.2505208,
          "majority": 191,
          "oldPrice": 190,
          "oldProb": 190
        },
        "selected": {
          "n": 4,
          "hits": 2,
          "up": 2,
          "rate": 0.5,
          "brier": 0.2522904,
          "majority": 2,
          "oldPrice": 2,
          "oldProb": 2
        },
        "price": {
          "mae": 1335.4242288,
          "same": 1334.54854,
          "old": 1336.8863302
        }
      },
      "2025": {
        "all": {
          "n": 365,
          "hits": 184,
          "up": 182,
          "rate": 0.5041096,
          "brier": 0.2498888,
          "majority": 182,
          "oldPrice": 178,
          "oldProb": 182
        },
        "selected": {
          "n": 1,
          "hits": 1,
          "up": 1,
          "rate": 1,
          "brier": 0.1945963,
          "majority": 1,
          "oldPrice": 1,
          "oldProb": 1
        },
        "price": {
          "mae": 1563.1309783,
          "same": 1563.606036,
          "old": 1569.7422765
        }
      },
      "2026": {
        "all": {
          "n": 273,
          "hits": 138,
          "up": 132,
          "rate": 0.5054945,
          "brier": 0.2504143,
          "majority": 132,
          "oldPrice": 142,
          "oldProb": 132
        },
        "selected": {
          "n": 0,
          "hits": 0,
          "up": 0,
          "rate": null
        },
        "price": {
          "mae": 1180.7993072,
          "same": 1179.9461138,
          "old": 1181.5001834
        }
      }
    },
    "experts": {
      "CatBoost": {
        "hits": 494,
        "brier": 0.2509018,
        "weight": 0.1734107
      },
      "MiniRocket": {
        "hits": 504,
        "brier": 0.2533585,
        "weight": 0.0709716
      },
      "ExtraTrees": {
        "hits": 512,
        "brier": 0.2502541,
        "weight": 0.2147011
      },
      "Logit": {
        "hits": 533,
        "brier": 0.2497129,
        "weight": 0.2349533
      },
      "KNN": {
        "hits": 513,
        "brier": 0.2513378,
        "weight": 0.1228416
      },
      "Prior": {
        "hits": 505,
        "brier": 0.250461,
        "weight": 0.1831217
      },
      "pool": {
        "hits": 507,
        "brier": 0.2501839,
        "weight": null
      },
      "stack": {
        "hits": 508,
        "brier": 0.2506499,
        "weight": null
      }
    },
    "example": {
      "origin": "2024-01-28",
      "day": "2024-01-29",
      "p": 0.5063519,
      "forecast": 42039.9080315,
      "actual": 43288.2460938,
      "previous": 42093.0270873,
      "selected": false
    },
    "extension": {
      "all": {
        "n": 74,
        "hits": 42,
        "up": 34,
        "rate": 0.5675676,
        "brier": 0.2478541,
        "majority": 34,
        "oldPrice": 38,
        "oldProb": 34
      },
      "selected": {
        "n": 0,
        "hits": 0,
        "up": 0,
        "rate": null
      },
      "last": "2026-12-13"
    },
    "traceHash": "5ae7cb99ab3003eababcc693ec229b4678eeba736516e80dc278a9c468010a9f"
  },
  "EURUSD": {
    "schema": 1,
    "name": "EURUSD",
    "sha": "9e78d0ed10508145f8269ae58eee2c82c77d3df4",
    "made": 1797279205,
    "first": "2024-01-01",
    "last": "2026-09-30",
    "sources": {
      "USD": 5976,
      "WTI": 5976,
      "SP": 5976,
      "VIX": 5976,
      "TNX": 5976,
      "IRX": 5972,
      "DFII10": 5976,
      "T10Y2Y": 5976,
      "DGS10": 5976,
      "COTEURUSD": 5976,
      "GPR": 5976
    },
    "training": 5211,
    "horizon": "1d",
    "rows": 713,
    "missing": 0,
    "flat": 2,
    "all": {
      "n": 711,
      "hits": 379,
      "up": 330,
      "rate": 0.533052,
      "brier": 0.2494043,
      "majority": 381,
      "oldPrice": 335,
      "oldProb": 358
    },
    "price": {
      "mae": 0.003418,
      "same": 0.0034247,
      "old": 0.0034324
    },
    "interval": [
      0.4936709,
      0.5738397
    ],
    "liftVsUp": [
      0.006294,
      0.1322082
    ],
    "selected": {
      "n": 187,
      "hits": 102,
      "up": 83,
      "rate": 0.5454545,
      "brier": 0.2489043,
      "majority": 104,
      "oldPrice": 90,
      "oldProb": 100
    },
    "threshold": 0.0272436,
    "over70": {
      "n": 0,
      "hits": 0,
      "up": 0,
      "rate": null
    },
    "drifts": 0,
    "annual": {
      "2024": {
        "all": {
          "n": 260,
          "hits": 133,
          "up": 119,
          "rate": 0.5115385,
          "brier": 0.2515629,
          "majority": 141,
          "oldPrice": 121,
          "oldProb": 127
        },
        "selected": {
          "n": 57,
          "hits": 28,
          "up": 27,
          "rate": 0.4912281,
          "brier": 0.2539833,
          "majority": 30,
          "oldPrice": 27,
          "oldProb": 26
        },
        "price": {
          "mae": 0.0029566,
          "same": 0.0029512,
          "old": 0.0029643
        }
      },
      "2025": {
        "all": {
          "n": 257,
          "hits": 135,
          "up": 126,
          "rate": 0.5252918,
          "brier": 0.2488687,
          "majority": 131,
          "oldPrice": 129,
          "oldProb": 129
        },
        "selected": {
          "n": 62,
          "hits": 34,
          "up": 28,
          "rate": 0.5483871,
          "brier": 0.2483376,
          "majority": 34,
          "oldPrice": 32,
          "oldProb": 35
        },
        "price": {
          "mae": 0.0040755,
          "same": 0.0040847,
          "old": 0.0040881
        }
      },
      "2026": {
        "all": {
          "n": 194,
          "hits": 111,
          "up": 85,
          "rate": 0.5721649,
          "brier": 0.2472209,
          "majority": 109,
          "oldPrice": 85,
          "oldProb": 102
        },
        "selected": {
          "n": 68,
          "hits": 40,
          "up": 28,
          "rate": 0.5882353,
          "brier": 0.2451636,
          "majority": 40,
          "oldPrice": 31,
          "oldProb": 39
        },
        "price": {
          "mae": 0.0031701,
          "same": 0.0031896,
          "old": 0.0031959
        }
      }
    },
    "experts": {
      "CatBoost": {
        "hits": 357,
        "brier": 0.2497694,
        "weight": 0.1472032
      },
      "MiniRocket": {
        "hits": 367,
        "brier": 0.2516174,
        "weight": 0.0897605
      },
      "ExtraTrees": {
        "hits": 371,
        "brier": 0.2498817,
        "weight": 0.1874456
      },
      "Logit": {
        "hits": 379,
        "brier": 0.2489499,
        "weight": 0.2041833
      },
      "KNN": {
        "hits": 369,
        "brier": 0.2500301,
        "weight": 0.1816497
      },
      "Prior": {
        "hits": 381,
        "brier": 0.2496053,
        "weight": 0.1897578
      },
      "pool": {
        "hits": 380,
        "brier": 0.2494196,
        "weight": null
      },
      "stack": {
        "hits": 372,
        "brier": 0.2496295,
        "weight": null
      }
    },
    "example": {
      "origin": "2024-01-26",
      "day": "2024-01-29",
      "p": 0.50782,
      "forecast": 1.0847536,
      "actual": 1.0843518,
      "previous": 1.0847577,
      "selected": false
    },
    "extension": {
      "all": {
        "n": 52,
        "hits": 29,
        "up": 21,
        "rate": 0.5576923,
        "brier": 0.2465687,
        "majority": 31,
        "oldPrice": 31,
        "oldProb": 31
      },
      "selected": {
        "n": 9,
        "hits": 7,
        "up": 2,
        "rate": 0.7777778,
        "brier": 0.2315466,
        "majority": 7,
        "oldPrice": 7,
        "oldProb": 7
      },
      "last": "2026-12-11"
    },
    "traceHash": "334655552e1bb7e19ce705cab1aaa278c79c167a07e8bba362f68f2f4ebfba46"
  },
  "GBPUSD": {
    "schema": 1,
    "name": "GBPUSD",
    "sha": "9e78d0ed10508145f8269ae58eee2c82c77d3df4",
    "made": 1797279230,
    "first": "2024-01-01",
    "last": "2026-09-30",
    "sources": {
      "USD": 5988,
      "WTI": 5988,
      "SP": 5988,
      "VIX": 5988,
      "TNX": 5988,
      "IRX": 5984,
      "DFII10": 5988,
      "T10Y2Y": 5988,
      "DGS10": 5988,
      "COTGBPUSD": 5988,
      "GPR": 5988
    },
    "training": 5223,
    "horizon": "1d",
    "rows": 713,
    "missing": 0,
    "flat": 0,
    "all": {
      "n": 713,
      "hits": 342,
      "up": 361,
      "rate": 0.4796634,
      "brier": 0.2503633,
      "majority": 352,
      "oldPrice": 349,
      "oldProb": 362
    },
    "price": {
      "mae": 0.0042671,
      "same": 0.004265,
      "old": 0.004269
    },
    "interval": [
      0.4431978,
      0.516129
    ],
    "liftVsUp": [
      -0.0806802,
      0.0238429
    ],
    "selected": {
      "n": 18,
      "hits": 13,
      "up": 8,
      "rate": 0.7222222,
      "brier": 0.2376718,
      "majority": 10,
      "oldPrice": 10,
      "oldProb": 12
    },
    "threshold": 0.025,
    "over70": {
      "n": 0,
      "hits": 0,
      "up": 0,
      "rate": null
    },
    "drifts": 0,
    "annual": {
      "2024": {
        "all": {
          "n": 262,
          "hits": 121,
          "up": 138,
          "rate": 0.4618321,
          "brier": 0.2506791,
          "majority": 124,
          "oldPrice": 123,
          "oldProb": 125
        },
        "selected": {
          "n": 5,
          "hits": 3,
          "up": 2,
          "rate": 0.6,
          "brier": 0.2450651,
          "majority": 3,
          "oldPrice": 3,
          "oldProb": 3
        },
        "price": {
          "mae": 0.0038216,
          "same": 0.0038174,
          "old": 0.0038251
        }
      },
      "2025": {
        "all": {
          "n": 257,
          "hits": 123,
          "up": 135,
          "rate": 0.4785992,
          "brier": 0.2506252,
          "majority": 122,
          "oldPrice": 135,
          "oldProb": 133
        },
        "selected": {
          "n": 2,
          "hits": 1,
          "up": 1,
          "rate": 0.5,
          "brier": 0.2498435,
          "majority": 1,
          "oldPrice": 1,
          "oldProb": 1
        },
        "price": {
          "mae": 0.0046838,
          "same": 0.0046788,
          "old": 0.0046725
        }
      },
      "2026": {
        "all": {
          "n": 194,
          "hits": 98,
          "up": 88,
          "rate": 0.5051546,
          "brier": 0.24959,
          "majority": 106,
          "oldPrice": 91,
          "oldProb": 104
        },
        "selected": {
          "n": 11,
          "hits": 9,
          "up": 5,
          "rate": 0.8181818,
          "brier": 0.2320981,
          "majority": 6,
          "oldPrice": 6,
          "oldProb": 8
        },
        "price": {
          "mae": 0.0043169,
          "same": 0.0043213,
          "old": 0.004334
        }
      }
    },
    "experts": {
      "CatBoost": {
        "hits": 326,
        "brier": 0.2523351,
        "weight": 0.1347994
      },
      "MiniRocket": {
        "hits": 360,
        "brier": 0.2510607,
        "weight": 0.1962516
      },
      "ExtraTrees": {
        "hits": 327,
        "brier": 0.2513958,
        "weight": 0.1609338
      },
      "Logit": {
        "hits": 364,
        "brier": 0.25013,
        "weight": 0.191538
      },
      "KNN": {
        "hits": 341,
        "brier": 0.2527082,
        "weight": 0.0822936
      },
      "Prior": {
        "hits": 352,
        "brier": 0.2501602,
        "weight": 0.2341836
      },
      "pool": {
        "hits": 344,
        "brier": 0.2505422,
        "weight": null
      },
      "stack": {
        "hits": 352,
        "brier": 0.2504659,
        "weight": null
      }
    },
    "example": {
      "origin": "2024-01-26",
      "day": "2024-01-29",
      "p": 0.4887063,
      "forecast": 1.2707435,
      "actual": 1.2697607,
      "previous": 1.2708945,
      "selected": false
    },
    "extension": {
      "all": {
        "n": 52,
        "hits": 23,
        "up": 27,
        "rate": 0.4423077,
        "brier": 0.2515366,
        "majority": 25,
        "oldPrice": 20,
        "oldProb": 22
      },
      "selected": {
        "n": 4,
        "hits": 2,
        "up": 2,
        "rate": 0.5,
        "brier": 0.2515823,
        "majority": 2,
        "oldPrice": 2,
        "oldProb": 1
      },
      "last": "2026-12-11"
    },
    "traceHash": "f5bed26328ae7fb36a72db9cad8a4417e51083a42e84ba223f46a23e8e653c6f"
  },
  "NAS100": {
    "schema": 1,
    "name": "NAS100",
    "sha": "9e78d0ed10508145f8269ae58eee2c82c77d3df4",
    "made": 1797279274,
    "first": "2024-01-02",
    "last": "2026-09-30",
    "sources": {
      "USD": 6623,
      "WTI": 6624,
      "SP": 6623,
      "VIX": 6623,
      "TNX": 6623,
      "IRX": 6619,
      "DFII10": 6043,
      "T10Y2Y": 6624,
      "DGS10": 6624,
      "COTNAS100": 6624,
      "GPR": 6624
    },
    "training": 5882,
    "horizon": "1d",
    "rows": 691,
    "missing": 0,
    "flat": 0,
    "all": {
      "n": 691,
      "hits": 391,
      "up": 391,
      "rate": 0.5658466,
      "brier": 0.2463966,
      "majority": 391,
      "oldPrice": 383,
      "oldProb": 391
    },
    "price": {
      "mae": 210.0098776,
      "same": 211.2272239,
      "old": 210.5496319
    },
    "interval": [
      0.5311143,
      0.5991317
    ],
    "liftVsUp": [
      0,
      0
    ],
    "selected": {
      "n": 6,
      "hits": 2,
      "up": 2,
      "rate": 0.3333333,
      "brier": 0.2866034,
      "majority": 2,
      "oldPrice": 2,
      "oldProb": 2
    },
    "threshold": 0.0822607,
    "over70": {
      "n": 0,
      "hits": 0,
      "up": 0,
      "rate": null
    },
    "drifts": 0,
    "annual": {
      "2024": {
        "all": {
          "n": 252,
          "hits": 145,
          "up": 145,
          "rate": 0.5753968,
          "brier": 0.2449777,
          "majority": 145,
          "oldPrice": 141,
          "oldProb": 145
        },
        "selected": {
          "n": 2,
          "hits": 1,
          "up": 1,
          "rate": 0.5,
          "brier": 0.2585304,
          "majority": 1,
          "oldPrice": 1,
          "oldProb": 1
        },
        "price": {
          "mae": 164.8465357,
          "same": 166.1247675,
          "old": 165.4101128
        }
      },
      "2025": {
        "all": {
          "n": 252,
          "hits": 143,
          "up": 143,
          "rate": 0.5674603,
          "brier": 0.2460516,
          "majority": 143,
          "oldPrice": 140,
          "oldProb": 143
        },
        "selected": {
          "n": 4,
          "hits": 1,
          "up": 1,
          "rate": 0.25,
          "brier": 0.3006399,
          "majority": 1,
          "oldPrice": 1,
          "oldProb": 1
        },
        "price": {
          "mae": 207.0662735,
          "same": 208.9747179,
          "old": 208.2845099
        }
      },
      "2026": {
        "all": {
          "n": 187,
          "hits": 103,
          "up": 103,
          "rate": 0.5508021,
          "brier": 0.2487735,
          "majority": 103,
          "oldPrice": 102,
          "oldProb": 103
        },
        "selected": {
          "n": 0,
          "hits": 0,
          "up": 0,
          "rate": null
        },
        "price": {
          "mae": 274.8384893,
          "same": 275.0424674,
          "old": 274.4318222
        }
      }
    },
    "experts": {
      "CatBoost": {
        "hits": 391,
        "brier": 0.2462313,
        "weight": 0.1782311
      },
      "MiniRocket": {
        "hits": 387,
        "brier": 0.2474203,
        "weight": 0.1830319
      },
      "ExtraTrees": {
        "hits": 389,
        "brier": 0.2470132,
        "weight": 0.165827
      },
      "Logit": {
        "hits": 385,
        "brier": 0.2467814,
        "weight": 0.143023
      },
      "KNN": {
        "hits": 367,
        "brier": 0.2484087,
        "weight": 0.0818249
      },
      "Prior": {
        "hits": 391,
        "brier": 0.2458088,
        "weight": 0.248062
      },
      "pool": {
        "hits": 391,
        "brier": 0.2462485,
        "weight": null
      },
      "stack": {
        "hits": 391,
        "brier": 0.2467027,
        "weight": null
      }
    },
    "example": {
      "origin": "2024-01-26",
      "day": "2024-01-29",
      "p": 0.5517878,
      "forecast": 17540.0760245,
      "actual": 17706,
      "previous": 17537.5271042,
      "selected": false
    },
    "extension": {
      "all": {
        "n": 51,
        "hits": 24,
        "up": 24,
        "rate": 0.4705882,
        "brier": 0.2543991,
        "majority": 24,
        "oldPrice": 30,
        "oldProb": 24
      },
      "selected": {
        "n": 0,
        "hits": 0,
        "up": 0,
        "rate": null
      },
      "last": "2026-12-11"
    },
    "traceHash": "bd8892faabb35c723851953b159d4282f11c96662d6c5399d209ad5333eb8e49"
  },
  "SPOT1H": {
    "schema": 1,
    "name": "SPOT1H",
    "sha": "2fadeaeb2cd4216d77c82423bd43e06a15ebab60",
    "made": 1797279611,
    "horizon": "1h",
    "first": "2024-01-02",
    "last": "2026-09-30",
    "rows": 11346,
    "all": {
      "n": 11320,
      "hits": 5754,
      "rate": 0.5083038869257951,
      "up": 5860,
      "brier": 0.2499239226193532
    },
    "price": {
      "mae": 6.407550831304371,
      "same": 6.408133306892296
    },
    "flat": 26,
    "missing": 3,
    "interval": [
      0.4975265017667845,
      0.518774293286219
    ],
    "liftVsUp": [
      -0.022084805653710248,
      0.00265017667844523
    ],
    "selected": {
      "n": 690,
      "hits": 372,
      "rate": 0.5391304347826087,
      "up": 366,
      "brier": 0.24876497998185534
    },
    "threshold": 0.02782314850962708,
    "over70": {
      "n": 0,
      "hits": 0,
      "rate": null,
      "up": 0
    },
    "simulation": {
      "n": 707,
      "win": 344,
      "sumBP": -1169.9143421880576,
      "averageBP": -1.6547586169562343
    },
    "annual": {
      "2024": {
        "count": 4143,
        "all": {
          "n": 4133,
          "hits": 2058,
          "rate": 0.49794338253084924,
          "up": 2173,
          "brier": 0.25015515078210737
        },
        "selected": {
          "n": 121,
          "hits": 61,
          "rate": 0.5041322314049587,
          "up": 52,
          "brier": 0.25108671592605325
        },
        "price": {
          "mae": 3.2639732681200186,
          "same": 3.263625512913345
        }
      },
      "2025": {
        "count": 4125,
        "all": {
          "n": 4113,
          "hits": 2177,
          "rate": 0.5292973498662776,
          "up": 2187,
          "brier": 0.24938385500825724
        },
        "selected": {
          "n": 216,
          "hits": 132,
          "rate": 0.6111111111111112,
          "up": 135,
          "brier": 0.24381174713712178
        },
        "price": {
          "mae": 5.875449710622836,
          "same": 5.88054169696969
        }
      },
      "2026": {
        "count": 3078,
        "all": {
          "n": 3074,
          "hits": 1519,
          "rate": 0.49414443721535456,
          "up": 1500,
          "brier": 0.2503356441833658
        },
        "selected": {
          "n": 353,
          "hits": 179,
          "rate": 0.5070821529745042,
          "up": 179,
          "brier": 0.25100001750370937
        },
        "price": {
          "mae": 11.351916967459053,
          "same": 11.347708089668622
        }
      }
    },
    "experts": {
      "Session": {
        "hits": 5716,
        "brier": 0.2500418916334744
      },
      "Logit": {
        "hits": 5750,
        "brier": 0.25014136675037524
      },
      "CatBoost": {
        "hits": 5715,
        "brier": 0.25059802501294304
      },
      "ExtraTrees": {
        "hits": 5809,
        "brier": 0.24981633801807146
      },
      "specialist": {
        "hits": 5700,
        "brier": 0.25070385569034054
      }
    },
    "traceHash": "224c095a0a37b62f9a77d8760ed367c3920fcacc85acefd302fbb9a73cdf7cd4"
  }
}
