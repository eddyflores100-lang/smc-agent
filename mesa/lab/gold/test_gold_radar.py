import datetime as dt,json,unittest
from gold_radar import UTC,parse_fred,parse_fed,parse_ics,parse_cftc,parse_news,run
NOW=dt.datetime(2026,12,14,16,tzinfo=UTC)
class RadarTests(unittest.TestCase):
 def test_fred_vintage(self):
  d=parse_fred('#2026-12-10| 2.80\n#2026-12-15| 2.85',NOW)
  self.assertEqual(d['observations'],[{'date':'2026-12-10','value':2.8}])
  self.assertIn('not point-in-time',d['vintage'])
 def test_fed_all_years(self):
  z=''.join(f'<h4><a>{y} FOMC Meetings</a></h4><div class="fomc-meeting__month"><strong>January</strong></div><div class="fomc-meeting__date">26-27*</div>' for y in (2026,2025,2024,2027))
  self.assertEqual(parse_fed(z,NOW)[0]['meeting_end_date_eastern'],'2027-01-27')
 def test_ics(self):
  s='BEGIN:VEVENT\nDTSTART;TZID=US-Eastern:20261215T083000\nSUMMARY:Producer Price Index\nEND:VEVENT'
  self.assertEqual(parse_ics(s,NOW)[0]['event_utc'],'2026-12-15T13:30:00+00:00')
 def test_cftc_excludes_combined(self):
  d={'report_date_as_yyyy_mm_dd':'2026-12-08','cftc_contract_market_code':'088691','market_and_exchange_names':'GOLD','m_money_positions_long_all':'34','m_money_positions_short_all':'5','futonly_or_combined':'FutOnly'}
  self.assertEqual(parse_cftc(json.dumps([d,dict(d,futonly_or_combined='Combined')]),NOW)[0]['managed_money_net_contracts'],29)
 def test_no_future_and_no_duplicates(self):
  x={'url':'https://example.org/a','title':'Gold','seendate':'20261214T140000Z'}
  self.assertEqual(len(parse_news(json.dumps({'articles':[x,x,dict(x,title='Future',seendate='20261214T170000Z')]}),NOW)),1)
 def test_outage_fail_closed(self):
  def fail(url):raise ValueError('failed')
  r=run(NOW,get=fail)
  self.assertFalse(r['signals_enabled'])
  self.assertTrue(all(s['state']=='unavailable' for s in r['sources'].values()))
if __name__=='__main__':unittest.main()
