"""Builds ../papers.json from OpenAlex (citations) and arXiv (newest). Run: python3 tools/fetch_papers.py"""
import hashlib, html, json, re, time, urllib.error, urllib.request, urllib.parse, pathlib, xml.etree.ElementTree as ET
OUT = pathlib.Path(__file__).resolve().parent.parent / 'papers.json'
CACHE = pathlib.Path(__file__).resolve().parent / '.cache'  # delete to refetch
# key: (title search terms, arXiv title terms, words that rule a title out)
CATS = {
 'vla': ['"vision-language-action" OR "robot foundation model" OR "robotic foundation model" OR "generalist robot" OR "generalist humanoid" OR "embodied language" OR "language model robot" OR "language models robotic" OR "robotics transformer" OR "language-conditioned robot" OR "open x-embodiment" OR "embodied AI"', ['vision-language-action','VLA','embodied']],
 'legged': ['"legged robot" OR "legged robots" OR "legged locomotion" OR "quadruped robot" OR "quadrupedal" OR "humanoid robot" OR "humanoid robots" OR "bipedal walking" OR "biped walking" OR "bipedal robot" OR "zero-moment point"', ['humanoid','quadruped','legged']],
 'soft': ['"soft robot" OR "soft robots" OR "soft robotics" OR "soft robotic" OR "soft actuator" OR "soft actuators" OR "continuum robot" OR "continuum robots" OR "soft gripper"', ['soft robot','continuum robot','soft gripper']],
 'medical': ['"surgical robot" OR "surgical robotics" OR "robotic surgery" OR "rehabilitation robot" OR "rehabilitation robotics" OR "exoskeleton" OR "exoskeletons" OR "medical robotics" OR "medical robots" OR "robot-assisted surgery"', ['surgical','exoskeleton','rehabilitation']],
 'drones': ['"quadrotor" OR "quadrotors" OR "quadcopter" OR "drone racing" OR "micro aerial vehicle" OR "micro aerial vehicles" OR "aerial robot" OR "aerial robots" OR "aerial manipulation"', ['quadrotor','drone','UAV','aerial']],
 'swarm': ['"swarm robotics" OR "robot swarm" OR "robot swarms" OR "multi-robot" OR "multirobot" OR "multiple mobile robots" OR "robot formation"', ['multi-robot','swarm']],
 'hri': ['"human-robot interaction" OR "human-robot collaboration" OR "social robot" OR "social robots" OR "socially assistive" OR "human-robot trust" OR "robot teleoperation" OR "sociable robots" OR "socially interactive robots"', ['human-robot','social robot']],
 'driving': ['"autonomous driving" OR "self-driving" OR "autonomous vehicles" OR "autonomous vehicle" OR "autonomous car" OR "driverless"', ['autonomous driving','self-driving','autonomous vehicle']],
 'slam': ['"SLAM" OR "simultaneous localization and mapping" OR "visual odometry" OR "visual-inertial" OR "lidar odometry" OR "occupancy grid" OR "occupancy grids"', ['SLAM','odometry','localization']],
 'planning': ['"motion planning" OR "path planning" OR "trajectory optimization" OR "rapidly-exploring random" OR "probabilistic roadmaps" OR "obstacle avoidance" OR "collision avoidance robot"', ['motion planning','path planning','trajectory optimization']],
 'manip': ['"robotic grasping" OR "robot grasping" OR "grasp synthesis" OR "robotic manipulation" OR "robot manipulation" OR "dexterous manipulation" OR "in-hand manipulation" OR "grasp detection" OR "bimanual manipulation" OR "robotic grasps" OR "robot manipulators" OR "tactile sensor robot"', ['grasp','manipulation','dexterous']],
 'learning': ['"diffusion policy" OR "sim-to-real" OR "domain randomization" OR "robot learning" OR "learning from demonstration" OR "imitation learning" OR "visuomotor policy" OR "visuomotor policies" OR "robot reinforcement learning" OR "reinforcement learning robotics" OR "movement primitives" OR "behavioral cloning"', ['imitation learning','reinforcement learning','sim-to-real']],
}
UA = {'User-Agent': 'robotics-world/1.0'}
SEL = 'id,title,cited_by_count,publication_year,publication_date,authorships,primary_location,doi,locations,is_retracted,primary_topic'
def openalex(q, extra='', n=100):
    f = f'title.search:{q},type:article|preprint|review{extra}'
    u = 'https://api.openalex.org/works?' + urllib.parse.urlencode({'filter': f, 'sort': 'cited_by_count:desc', 'per-page': n, 'select': SEL})
    CACHE.mkdir(exist_ok=True)
    hit = CACHE / (hashlib.sha1(u.encode()).hexdigest() + '.json')
    if hit.exists(): return json.loads(hit.read_text())['results']
    for attempt in range(4):
        time.sleep(3)
        try:
            body = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
            hit.write_bytes(body)
            return json.loads(body)['results']
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 3: raise
            wait = int(e.headers.get('Retry-After') or 15)
            if wait > 90: raise
            time.sleep(wait)
clean = lambda s: re.sub(r'\s+', ' ', re.sub(r'[${}\\]|_(?=\{)', '', re.sub(r'<[^>]+>', '', html.unescape(s or '')))).replace('--', '-').strip()
norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
# Title matches that are really about biology, neuroscience, chemistry or something else
OFF_TOPIC = re.compile(r"receptor|lymphoprolif|hematopoie|slammer|measles|virus|crustacean|\bDNA\b|hydrocortisone|trail making|cortical|cortex|neural circuits|optic ataxia|"
    r"zero time-lag|visuomotor (transform|integration|adapt)|explicit strategy|brain activation|motor system in language|molecular|protein|chemistry and materials|microneedle|"
    r"critical-path|magpie|angiogram|finger decod|UAV-?\s?(enabled )?communication|sensing and communications|GUI agents|genetic algorithm and particle|exoskeleton as an example|tonsil|tongue|implant placement", re.I)
def authors(names): return (', '.join(names[:3]) + (f' +{len(names)-3}' if len(names) > 3 else ''))
def conv(w, cat):
    ax = next((l['landing_page_url'] for l in w['locations'] or [] if 'arxiv.org/abs' in str(l.get('landing_page_url'))), None)
    src = ((w.get('primary_location') or {}).get('source') or {}).get('display_name') or ''
    return dict(id=w['id'].split('/')[-1], c=cat, t=clean(w['title']), a=authors([x['author']['display_name'] for x in w['authorships']]),
                y=w['publication_year'], n=w['cited_by_count'], v=src, u=(ax or w['doi'] or w['id']).replace('http://arxiv', 'https://arxiv'))
def arxiv_new():
    hit = CACHE / ('arxiv-' + time.strftime('%Y-%m-%d') + '.json')
    if hit.exists(): return json.loads(hit.read_text())
    ns = {'a': 'http://www.w3.org/2005/Atom'}; out = []
    for start in (0, 400):
        u = f'https://export.arxiv.org/api/query?search_query=cat:cs.RO&start={start}&max_results=400&sortBy=submittedDate&sortOrder=descending'
        r = ET.fromstring(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read())
        for e in r.findall('a:entry', ns):
            url = e.find('a:id', ns).text.replace('http:', 'https:')
            out.append(dict(id='ax' + re.sub(r'v\d+$', '', url.split('/')[-1]).replace('.', '_'), t=clean(e.find('a:title', ns).text),
                a=authors([x.find('a:name', ns).text for x in e.findall('a:author', ns)]), y=int(e.find('a:published', ns).text[:4]),
                d=e.find('a:published', ns).text[:10], n=0, v='arXiv', u=url))
        time.sleep(4)
    hit.write_text(json.dumps(out))
    return out
seen, papers = set(), []
def add(p):
    k = norm(p['t'])
    if len(k) < 6 or k in seen or OFF_TOPIC.search(p['t']) or not p['y'] or not p['u'].startswith('https://'): return False
    seen.add(k); papers.append(p); return True
raw = {}
for c, (q, _) in CATS.items():
    raw[c] = (openalex(q), openalex(q, ',from_publication_date:2024-01-01', 50))
for c, (classic, recent) in raw.items():
    for pool, cap in ((classic, 26), (recent, 10)):
        k = 0
        for w in pool:
            if k >= cap: break
            if w.get('is_retracted') or not w['title'] or not w['authorships']: continue
            k += add(conv(w, c))
fresh = arxiv_new()
for c, (_, terms) in CATS.items():
    k = 0
    for p in fresh:
        if k >= 4: break
        if any(re.search(r'\b' + re.escape(t), p['t'], re.I) for t in terms): k += add({**p, 'c': c, 'new': 1})
OUT.write_text(json.dumps({'built': time.strftime('%Y-%m-%d'), 'papers': papers}, ensure_ascii=False, separators=(',', ':')))
print(len(papers), OUT.stat().st_size)
