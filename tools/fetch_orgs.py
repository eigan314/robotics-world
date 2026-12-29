"""Adds universities, labs, companies and recent-use counts. Run after fetch_papers.py:
python3 tools/fetch_orgs.py   -> writes ../space.json"""
import collections, hashlib, json, pathlib, re, sys, time, urllib.error, urllib.parse, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).parent))
ROOT = pathlib.Path(__file__).resolve().parent.parent; CACHE = ROOT / 'tools/.cache'; CACHE.mkdir(exist_ok=True)
src = (ROOT / 'tools/fetch_papers.py').read_text()
ns = {'__file__': str(ROOT / 'tools/fetch_papers.py')}; exec(src[:src.index('seen, papers = set()')], ns)   # reuse helpers, no fetching
clean, norm, conv, OFF, UA = ns['clean'], ns['norm'], ns['conv'], ns['OFF_TOPIC'], ns['UA']
SEL = ns['SEL'] + ',counts_by_year'   # authorships include the printed affiliations
TOPICS = {'T10653': 'manip', 'T10191': 'slam', 'T10586': 'planning', 'T10462': 'learning', 'T10868': 'soft', 'T10709': 'hri', 'T10879': 'legged', 'T11099': 'driving', 'T11023': 'medical', 'T12784': 'swarm', 'T10571': 'manip'}
TITLE_FIELD = [('vla', r'vision-language-action|\bVLA|foundation model|generalist (robot|humanoid)|RT-[12X]\b|embodied|language model|^π'), ('drones', r'quadrotor|quadcopter|drone|aerial|\bUAV|\bMAV|multirotor|flying|flapping|insect-scale'),
  ('swarm', r'swarm|multi-?robot|multiple (mobile )?robots|formation control|modular robot'), ('medical', r'surg|exoskelet|rehabilit|prosthe|orthos|gait training|catheter|endoscop|medical'), ('soft', r'soft (robot|actuator|gripper|machine|matter)|continuum robot|artificial muscle|pneumatic|origami'),
  ('legged', r'legged|quadruped|humanoid|biped|walking|locomotion|running robot|cassie'), ('driving', r'autonomous (driving|vehicle|car)|self-driving|driverless|urban driving|waymo|nuscenes|\bdriving'), ('hri', r'human[-–\s]?robot|social robot|sociab|trust'),
  ('slam', r'\bSLAM\b|odometry|localization|mapping|visual[-–]inertial|lidar|place recognition|loop clos'), ('planning', r'motion planning|path planning|trajector|obstacle avoid|roadmap|rapidly[- ]exploring'), ('manip', r'grasp|manipulat|dexter|tactile|in-hand|gripper|pick'), ('learning', r'reinforcement|imitation|policy|sim-?to-?real|demonstration|learning')]
# type, id, name, OpenAlex institution ids (or a phrase in the authors' printed affiliation)
ORGS = [
 ('uni', 'mit', 'MIT', 'I63966007'), ('uni', 'cmu', 'Carnegie Mellon', 'I74973139'), ('uni', 'stanford', 'Stanford', 'I97018004'), ('uni', 'berkeley', 'UC Berkeley', 'I95457486'),
 ('uni', 'eth', 'ETH Zurich', 'I35440088'), ('uni', 'gatech', 'Georgia Tech', 'I130701444'), ('uni', 'harvard', 'Harvard', 'I136199984'), ('uni', 'penn', 'University of Pennsylvania', 'I79576946'),
 ('uni', 'umich', 'University of Michigan', 'I27837315'), ('uni', 'tsinghua', 'Tsinghua University', 'I99065089'), ('uni', 'imperial', 'Imperial College London', 'I47508984'), ('uni', 'epfl', 'EPFL', 'I5124864'),
 ('uni', 'oxford', 'University of Oxford', 'I40120149'), ('uni', 'tum', 'TU Munich', 'I62916508'), ('uni', 'uzh', 'University of Zurich', 'I202697423'), ('uni', 'kaist', 'KAIST', 'I157485424'),
 ('lab', 'csail', 'MIT CSAIL', 'I4405258931'), ('lab', 'ri', 'CMU Robotics Institute', r'@I74973139@robotics institute'), ('lab', 'sail', 'Stanford AI Lab', r'@I97018004@(artificial intelligence|\bAI\b) lab|stanford (AI|robotics)|robotics lab'),
 ('lab', 'grasp', 'Penn GRASP Lab', r'@I79576946@\bGRASP\b|general robotics'), ('lab', 'rsl', 'ETH Robotic Systems Lab', r'@I35440088@robotic systems lab|\bRSL\b'), ('lab', 'asl', 'ETH Autonomous Systems Lab', r'@I35440088@autonomous systems lab|\bASL\b'),
 ('lab', 'rpg', 'UZH Robotics and Perception', r'@I202697423@robotics and perception|\bRPG\b'), ('lab', 'wyss', 'Harvard Wyss Institute', 'I44142251'), ('lab', 'iit', 'Italian Institute of Technology', 'I30771326'), ('lab', 'mpi', 'Max Planck Intelligent Systems', 'I4210135521'), ('lab', 'jpl', 'NASA JPL', 'I1334627681'), ('lab', 'dlr', 'DLR', 'I2898391981'), ('lab', 'tri', 'Toyota Research Institute', 'I4391768151'),
 ('co', 'google', 'Google and DeepMind', 'I1291425158|I4210090411'), ('co', 'nvidia', 'NVIDIA', 'I4210127875'), ('co', 'meta', 'Meta', 'I4210114444'), ('co', 'intel', 'Intel', 'I1343180700|I4210094487'), ('co', 'bd', 'Boston Dynamics', 'I4210143335'), ('co', 'disney', 'Disney Research', 'I4210137357'), ('co', 'msft', 'Microsoft', 'I1290206253'),
]
# Papers whose company is well known but missing from the affiliation data. Matched by exact title start.
KNOWN = {
 'openai': ('OpenAI', ['Learning dexterous in-hand manipulation', "Solving Rubik's Cube with a Robot Hand", 'Domain randomization for transferring deep neural networks from simulation to the real world']),
 'pi': ('Physical Intelligence', ['π₀: A Vision-Language-Action Flow Model', 'π0.5: a Vision-Language-Action Model', 'π0.7: a Steerable Generalist', 'FAST: Efficient Action Tokenization', 'Hi Robot: Open-Ended Instruction Following', 'Real-Time Execution of Action Chunking Flow Policies', 'Knowledge Insulating Vision-Language-Action']),
 'waymo': ('Waymo', ['Scalability in Perception for Autonomous Driving: Waymo', 'ChauffeurNet', 'EMMA: End-to-End Multimodal Model', 'MultiPath: Multiple Probabilistic', 'VectorNet: Encoding HD Maps', 'Large Scale Interactive Motion Forecasting']),
 'wayve': ('Wayve', ['Learning to Drive in a Day', 'GAIA-1: A Generative World Model', 'LingoQA', 'Urban Driving with Conditional Imitation Learning', 'FIERY: Future Instance Prediction']),
 'motional': ('Motional and nuTonomy', ['nuScenes: A Multimodal Dataset', 'PointPillars: Fast Encoders', 'nuPlan: A closed-loop']),
 'hf': ('Hugging Face', ['SmolVLA', 'LeRobot: An Open-Source Library']),
 'google': ('Google and DeepMind', ['RT-2: Vision-Language-Action', 'RT-1: Robotics Transformer', 'Do As I Can, Not As I Say', 'PaLM-E: An Embodied', 'Gemini Robotics', 'RoboCat: A Self-Improving', 'Code as Policies', 'Inner Monologue: Embodied']),
 'nvidia': ('NVIDIA', ['GR00T N1', 'Isaac Gym: High Performance', 'Isaac Lab: A GPU', 'Eureka: Human-Level Reward']),
 'xiaomi': ('Xiaomi Robotics', ['Xiaomi-Robotics']),
 'agibot': ('AgiBot', ['AgiBot World Colosseo']),
 'skydio': ('Skydio', ['SymForce: Symbolic Computation']),
 'galbot': ('Galbot', ['GraspVLA: a Grasping Foundation Model']),
}
ARXIV = '2410.24164 2504.16054 2501.09747 2502.19417 2506.07339 1910.07113 1703.06907 1808.00177 1812.05784 1903.11027 2310.12931 2503.06669 2204.07889 2505.03233 2212.06817 2204.01691 2303.03378 2209.07753 2207.05608 2506.01844 2503.20020'.split()
WORKS = 'W2810677299 W2905076052 W2905173465 W2980160556 W2990881695 W3034722190 W3035172746 W3156216502 W3176012696 W4214530037 W4387294122 W4403843558 W4416613198 W7131860508'.split()   # OpenAlex ids for titles whose arXiv record is missing
STARTUPS = {'pi', 'wayve', 'hf', 'agibot', 'skydio', 'galbot'}
# The reinforcement-learning topic also holds general AI papers, so those must mention robotics
NOT_ROBOTS = re.compile(r'atari|starcraft|minecraft|open-ended embodied agent with large|LLM agents|GUI agent|video game', re.I)
ROBOTS = re.compile(r'robot|manipulat|grasp|locomot|legged|humanoid|quadrup|driving|drive\b|vehicle|drone|quadrotor|UAV|embodied|dexter|visuomotor|sim-?to-?real|navigation|in-hand|automation|mechatron|imitation|demonstration|exoskelet|vision-language-action|transferring deep neural|habitat|isaac|eureka|PaLM-E|inner monologue|code as policies|do as i can|chauffeur', re.I)
def get(params):
    u = 'https://api.openalex.org/works?' + urllib.parse.urlencode(params); hit = CACHE / ('o' + hashlib.sha1(u.encode()).hexdigest() + '.json')
    if hit.exists(): return json.loads(hit.read_text())['results']
    for k in range(2):
        time.sleep(1.2)
        try: b = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=45).read(); hit.write_bytes(b); return json.loads(b)['results']
        except urllib.error.HTTPError as e:
            wait = int(e.headers.get('Retry-After') or 8); print('HTTP', e.code, 'wait', wait, e.read()[:160], flush=True)
            if e.code != 429 or wait > 40: raise
            time.sleep(wait)
    return None   # search is busy; run again later, finished lookups are cached
if __name__ == '__main__':
    base = json.loads((ROOT / 'papers.json').read_text())['papers']; P = {p['id']: {**p, 'core': 1, 'o': []} for p in base}; byT = {norm(p['t']): p['id'] for p in base}; use = {}
    def field(w):
        t = clean(w['title'])
        for f, r in TITLE_FIELD:
            if re.search(r, t, re.I): return f
        return TOPICS.get(((w.get('primary_topic') or {}).get('id') or '').split('/')[-1])
    def add(w, org, known=None):   # known: field to use for hand-checked papers, which skip the topic filter
        if not w['title'] or not w['authorships'] or w.get('is_retracted') or OFF.search(w['title']): return False
        k = norm(clean(w['title'])); i = byT.get(k)
        if not i:
            f = field(w) or known; venue = ((w.get('primary_location') or {}).get('source') or {}).get('display_name') or ''
            top = ((w.get('primary_topic') or {}).get('id') or '').split('/')[-1]
            if not known and NOT_ROBOTS.search(w['title']) or not known and (top in ('T10462', 'T10709', '') and not ROBOTS.search(w['title'] + ' ' + venue)): return False
            if not f or not w['publication_year']: return False
            p = conv(w, f); i = p['id']; P[i] = {**p, 'o': []}; byT[k] = i
        use.setdefault(i, w.get('counts_by_year'))
        if org not in P[i]['o']: P[i]['o'].append(org)
        return True
    ids = [i for i in P if i[0] == 'W']
    for k in range(0, len(ids), 100):
        for w in get({'filter': 'openalex:' + '|'.join(ids[k:k + 100]), 'per-page': 100, 'select': SEL}):
            i = w['id'].split('/')[-1]; use[i] = w['counts_by_year']
            have = {x['id'].split('/')[-1] for a in w['authorships'] for x in a['institutions']}
            for _, oid, _, q in ORGS:
                if q[0] == 'I' and have & set(q.split('|')) and i in P: P[i]['o'].append(oid)
    skipped = []
    for typ, oid, name, q in ORGS:
        inst, lab = (q.split('@', 2)[1:] if q[0] == '@' else (q, None)); res = []
        # Labs are found by the affiliation printed on the paper, within their university's papers
        for page in ((1, 2, 3) if lab else (1,)):
            part = get({'filter': f'authorships.institutions.id:{inst},primary_topic.id:{"|".join(TOPICS)},type:article|preprint|review', 'sort': 'cited_by_count:desc', 'per-page': 100 if lab else 40, 'select': SEL} | ({'page': page} if lab else {}))
            if part is None: skipped.append(name); break
            res += part
        if lab: res = [w for w in res if any(re.search(lab, t, re.I) for x in w['authorships'] if any(i['id'].endswith(inst) for i in x['institutions']) for t in x.get('raw_affiliation_strings') or [])]
        n = 0
        for w in res:
            if n >= 24: break
            n += add(w, oid)
        print(name, n, flush=True)
    # Looked up by arXiv id, then checked against the title, so a wrong id can never add a wrong paper
    titles = [(k, t) for k, (_, ts) in KNOWN.items() for t in ts]; missing = []
    found = [w for k in range(0, len(ARXIV), 40) for w in get({'filter': 'doi:' + '|'.join('10.48550/arxiv.' + i for i in ARXIV[k:k + 40]), 'per-page': 100, 'select': SEL}) or []]
    found += get({'filter': 'openalex:' + '|'.join(WORKS), 'per-page': 100, 'select': SEL}) or []
    for org, t in titles:
        got = [w for w in found if w['title'] and norm(clean(w['title'])).startswith(norm(t))]
        old = [i for n_, i in byT.items() if n_.startswith(norm(t))]
        if old: [P[i]['o'].append(org) for i in old if org not in P[i]['o']]
        elif not (got and add(got[0], org, 'driving' if org in ('waymo', 'wayve', 'motional') else 'vla')): missing.append((org, t))
    print('skipped:', skipped, 'not found:', missing)
    for i, c in use.items():
        if i in P: P[i]['r'] = sum(x['cited_by_count'] for x in c or [] if x['year'] >= 2025)
    names = {o: {'t': t, 'n': n} for t, o, n, _ in ORGS} | {k: {'t': 'co', 'n': n} for k, (n, _) in KNOWN.items()}
    for k in STARTUPS & set(names): names[k]['s'] = 1
    count = collections.Counter(o for p in P.values() for o in p['o'])
    (ROOT / 'space.json').write_text(json.dumps({'built': time.strftime('%Y-%m-%d'), 'orgs': {k: v for k, v in names.items() if count[k]}, 'papers': list(P.values())}, ensure_ascii=False, separators=(',', ':')))
    print(len(P), 'papers', {names[k]['n']: c for k, c in count.most_common()})
