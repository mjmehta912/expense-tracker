"""Writes the last few NAVs of every mutual fund scheme to one JSON file, from AMFI's own report.

The app downloads the whole list and picks its funds on the phone, so nobody's holdings are in here.
"dates" is newest first; each scheme code has one NAV per date, 0 where none was put out.
Usage: python3 scripts/funds.py out.json
"""
import json, sys
from datetime import datetime, timedelta, timezone

from prices import fetch

URL = 'https://portal.amfiindia.com/DownloadNAVHistoryReport_Po.aspx?frmdt={:%d-%b-%Y}&todt={:%d-%b-%Y}'


def main(out):
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    raw = fetch(URL.format(today - timedelta(10), today)) or b''
    lines = [[c.strip() for c in l.split(';')] for l in raw.decode('utf-8', 'replace').splitlines()]
    head = next((l for l in lines if l[0] == 'Scheme Code'), None)
    if not head or not {'Net Asset Value', 'Date'} <= set(head):
        sys.exit('not a NAV report, so nothing is published')
    nav_at, date_at, navs = head.index('Net Asset Value'), head.index('Date'), {}
    for l in lines:
        if len(l) != len(head) or not l[0].isdigit():
            continue
        try:
            nav, day = float(l[nav_at]), datetime.strptime(l[date_at], '%d-%b-%Y').date()
        except ValueError:  # "N.A."
            continue
        if 0 < nav < float('inf') and day <= today:
            navs.setdefault(l[0], {})[day.isoformat()] = nav
    if len(navs) < 5000:
        sys.exit(f'only {len(navs)} schemes, so nothing is published')
    dates = sorted({d for n in navs.values() for d in n}, reverse=True)
    with open(out, 'w') as f:
        json.dump({'dates': dates, 'navs': {c: [n.get(d, 0) for d in dates] for c, n in navs.items()}}, f, separators=(',', ':'))
    print(len(navs), 'schemes |', ', '.join(f'{d} {sum(d in n for n in navs.values())}' for d in dates))


if __name__ == '__main__':
    main(sys.argv[1])
