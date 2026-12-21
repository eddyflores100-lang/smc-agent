"""Read-only deployment check with observed data from the public application."""
from playwright.sync_api import sync_playwright
import shutil
import csv
import io

origin='https://smc.utalabs.tech'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('google-chrome'),headless=True)
    for width in (320,360,412,1440):
        page=browser.new_page(viewport={'width':width,'height':850},locale='es-EC',is_mobile=width<600,has_touch=width<600)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.on('request',lambda r:errors.append('broker') if '/broker' in r.url else None)
        with page.expect_response(origin+'/mesa/spot/datos',timeout=18000) as check:
            doc=page.goto(origin+'/mesa/spot?modo=dummy',wait_until='domcontentloaded')
            print('Page',doc.status,page.title())
            assert doc.status==200
        assert check.value.ok
        data=check.value.json()
        print('PUBLIC', {k:data.get(k) for k in ['status','reason','availability','checked','now','bbo']})
        print('SOURCES',list((data.get('macro') or {}).get('sources',{})))
        print('COUNTS',len(data['daily']),len(data['ticks']),data['stats']['n'])
        assert data['version']=='spot-h1-v1'
        assert data['stats']['hits']<=data['stats']['n']<=data['stats']['selected']
        assert len(data['daily'])>=2
        assert all(t['bid']<t['ask'] and t['stamp']<=data['now']+2 for t in data['ticks'])
        page.locator('#price small').wait_for(timeout=18000)
        assert page.locator('#notice').is_hidden()
        review=data['review']
        assert review['n']<=review['accepted']<=review['logged']
        assert review['n']+review['pending']+review['flat']+review['missing']==review['accepted']
        page.locator('#revision summary').click()
        assert '278 de 553' in page.locator('#reviewStudy').inner_text()
        assert page.locator('#reviewCards > div').count()==4
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,'review')
        if width==360:
            with page.expect_download(timeout=15000) as exported:
                page.locator('#reviewCSV').click()
            verified=list(csv.reader(io.StringIO(exported.value.path().read_text(encoding='utf-8'))))
            assert verified[0][7]=='entrada_utc' and all(len(row)==16 for row in verified)
            print('REVIEW EXPORT',len(verified)-1,'saved proposals')
        page.locator('#revision summary').click()
        page.locator('#guide').click()
        page.locator('[data-answer=score]').click()
        assert '100' in page.locator('#reply').inner_text()
        page.locator('[data-answer=events]').click()
        assert 'empleo' in page.locator('#reply').inner_text()
        for _ in range(4):page.locator('#advance').click()
        assert page.locator('#ledger').evaluate('e=>e.open')
        month=page.locator('#archiveMonth').input_value()
        with page.expect_response(origin+'/mesa/spot/registro?mes='+month) as archive:
            page.locator('#loadArchive').click()
        assert archive.value.ok
        rows=archive.value.json()['rows']
        page.locator('#csv').wait_for()
        assert page.locator('#rows .item').count()==len(rows)
        with page.expect_download(timeout=12000) as saved:
            page.locator('#csv').click()
        file=saved.value
        assert month in file.suggested_filename and file.suggested_filename.endswith('.csv')
        contents=list(csv.reader(io.StringIO(file.path().read_text(encoding='utf-8'))))
        assert contents[0][0]=='modelo' and all(len(row)==19 for row in contents)
        assert len(contents)>=len(rows)+1
        page.locator('#recentRows').click()
        assert page.locator('#csv').is_hidden()
        page.locator('#agenda summary').click()
        assert page.locator('#calendarList a').count()==min(3,len(data['agenda']['upcoming']))
        assert len(data['evidence']['events'])==3
        assert data['evidence']['events']['fomc']['hours']==22
        assert page.locator('#impacts .item').count()==3
        for cat in ['cpi','empsit','fomc']:
            page.locator('[data-event='+cat+']').click()
            assert page.locator('#impacts .item').count()==1
            assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,cat)
        page.locator('[data-event=all]').click()
        page.locator('#reminder').check()
        with page.expect_download(timeout=12000) as cal:
            page.locator('#ics').click()
        calendar=cal.value.path().read_text(encoding='utf-8')
        assert calendar.count('BEGIN:VEVENT')==32 and calendar.count('TRIGGER:-PT15M')==32
        assert 'DTSTART:20270108T133000Z' in calendar
        page.locator('#calidad summary').click()
        assert '0,25014' in page.locator('#calibration').inner_text()
        assert page.locator('#bands .item').count()==4
        for key in ['duo','trained','joint','blend','symmetric','base']:
            page.locator('#testModel').select_option(key)
            assert page.locator('#yearAudit .item').count()==5
            assert 'NaN' not in page.locator('#calidad').inner_text()
            assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,key)
        print('Evidence',width,month,len(rows),'actual records, 6 analyses, 32 releases, calendars and CSV checked')

        page.locator('#historical summary').click()
        assert '973' in page.locator('#study').inner_text() and '109' in page.locator('#study').inner_text()
        assert data.get('bbo') and data['bbo']['ask']>data['bbo']['bid']>0
        assert data.get('macro') and len(data['macro']['sources'])>=6
        assert '76 %' in page.locator('#goal').inner_text()
        assert page.locator('.market-switch a').count()==5
        page.locator('#comparativa summary').first.click()
        page.locator('[data-period=combined]').click()
        assert '11846' in page.locator('#compareCaption').inner_text()
        assert '53,61' in page.locator('#duel').inner_text()
        page.locator('[data-period=october]').click()
        assert '232' in page.locator('#compareCaption').inner_text()
        page.locator('[data-period=recent]').click()
        assert '59,38' in page.locator('#duel').inner_text()
        assert '26 horas' in page.locator('#overlap').inner_text()
        page.locator('#strategy').select_option('duo')
        assert '65,38' in page.locator('#duel').inner_text()
        page.locator('[data-period=archive]').click()
        assert '419' in page.locator('#duel').inner_text()
        assert 'menor al 5' in page.locator('#strength').inner_text()
        for option in ['trained','joint','consensus','breakout','trend','contrary','agreement','confirm']:
            page.locator('#strategy').select_option(option)
            assert page.locator('#duel section').count()==2
            assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,option)
        page.locator('[data-period=live]').click()
        page.locator('#theme').click()
        page.locator('[data-range=week]').click()
        assert '5 cierres' in page.locator('#chartSource').inner_text()
        page.locator('#pro').click()
        assert page.locator('#technical').is_visible()
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1
        assert not errors,errors
        print('LIVE',width,page.locator('#signal').inner_text(),page.locator('#source').inner_text())
        page.close()
    browser.close()
