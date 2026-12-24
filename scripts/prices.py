"""Writes the closing price of every NSE and BSE share to one JSON file, from the exchanges' own daily files.

The app downloads the whole list and picks its shares on the phone, so nobody's holdings are in here.
Each row: ISIN, symbol, name, close, close before that, and the date when it is not the newest.
Usage: python3 scripts/prices.py out.json
"""
import csv, io, json, sys, time, urllib.error, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

NSE = 'https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_{:%Y%m%d}_F_0000.csv.zip'
BSE = 'https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_{:%Y%m%d}_F_0000.CSV'
# Shares, ETFs, trusts and gold bonds. Other series are debt.
SERIES = {'NSE': set('EQ BE BZ SM ST IV RR GB'.split()), 'BSE': set('A B E IF M MS MT P T X XT Z'.split())}
HEAD = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143 Safari/537.36', 'Referer': 'https://www.bseindia.com/'}


def fetch(url):
    for wait in (0, 3, 8):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEAD), timeout=25) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None  # holiday, weekend, or not out yet
            error = e
        except OSError as e:
            error = e
    print('could not fetch', url, error, file=sys.stderr)
    return None


def day(d, src):
    raw = fetch((NSE if src == 'NSE' else BSE).format(d))
    if not raw:
        return []
    try:
        if src == 'NSE':
            z = zipfile.ZipFile(io.BytesIO(raw))
            raw = z.read(z.namelist()[0])
        rows = []
        for r in csv.DictReader(io.StringIO(raw.decode('utf-8', 'replace'))):
            if r['SctySrs'].strip() in SERIES[src] and len(r['ISIN']) == 12 and float(r['ClsPric']) > 0 and r['TradDt'] == d.isoformat():
                rows.append((r['ISIN'], r['TckrSymb'].strip(), ' '.join(r['FinInstrmNm'].split()).upper(), float(r['ClsPric']), r['TradDt'], float(r['PrvsClsgPric'] or 0)))
        return rows
    except (KeyError, ValueError, zipfile.BadZipFile) as e:  # a web page instead of the file
        print('not a price file:', src, d, repr(e), file=sys.stderr)
        return []


def main(out):
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    jobs = [(today - timedelta(n), s) for n in range(8, -1, -1) for s in ('BSE', 'NSE')]
    jobs = [j for j in jobs if j[0].weekday() < 5 or j[0] >= today - timedelta(3)]  # special weekend sessions
    with ThreadPoolExecutor(4) as pool:
        days = list(pool.map(lambda j: day(*j), jobs))
    # Oldest first, BSE before NSE: the newest NSE price wins, and a share that did not trade today keeps its last one.
    best = {r[0]: r for rows in days for r in rows}
    if len(best) < 3000:
        sys.exit(f'only {len(best)} prices, so nothing is published')
    latest = max(r[4] for r in best.values())
    rows = [[*r[:4], r[5]] + ([] if r[4] == latest else [r[4]]) for r in sorted(best.values(), key=lambda r: r[1])]
    with open(out, 'w') as f:
        json.dump({'date': latest, 'rows': rows}, f, separators=(',', ':'))
    print(len(rows), 'prices for', latest, '|', ', '.join(f'{s} {d:%d%b} {len(x)}' for (d, s), x in zip(jobs, days) if x))


if __name__ == '__main__':
    main(sys.argv[1])
