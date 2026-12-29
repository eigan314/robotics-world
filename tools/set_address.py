"""Puts the site's web address into index.html so X can find the preview image.
Run: python3 tools/set_address.py https://name.github.io/robotics-world"""
import pathlib, re, sys
if len(sys.argv) != 2 or not re.fullmatch(r'https://[A-Za-z0-9.\-]+(/[A-Za-z0-9._\-]+)*/?', sys.argv[1]): sys.exit(__doc__)
url, page = sys.argv[1].rstrip('/'), pathlib.Path(__file__).resolve().parent.parent / 'index.html'
s = page.read_text()
s = re.sub(r'(property="og:url" content=")[^"]*', lambda m: m[1] + url + '/', s)
s = re.sub(r'((?:property="og:image"|name="twitter:image") content=")[^"]*', lambda m: m[1] + url + '/og.png', s)
s = re.sub(r'<!-- X needs the full web address.*?-->', '<!-- Set by tools/set_address.py. X needs the full web address here. -->', s)
page.write_text(s); print('Address set to', url + '/')
