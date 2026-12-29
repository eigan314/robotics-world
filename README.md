# Robotics Universe

Fly through robotics research. Every planet is a real paper.

Stars are fields, universities, labs or companies, depending on the view you pick. A bigger planet has more citations,
planets with rings have 5,000 or more, and the newest papers orbit closest to the star.
"Most used now" ranks papers by citations received since 2025.

Run it from this folder, then open http://localhost:4173

    python3 -m http.server 4173

Refresh the papers (uses OpenAlex and arXiv, takes a few minutes). Delete `tools/.cache` first to refetch citations:

    python3 tools/fetch_papers.py
    python3 tools/fetch_orgs.py

The first writes `papers.json`, the second adds organizations and writes `space.json`, which the site loads.

It is a static site: to publish, upload this folder to any static host.
Views and field names are at the top of `main.js`. Organizations are at the top of `tools/fetch_orgs.py`.
Three.js and fonts load from public CDNs.

Known limits: fields are assigned by matching words in titles, and organizations come from the affiliations OpenAlex
has on record plus a short hand-checked list, so expect a few odd placements and gaps. Rankings cover the papers in this
collection, not all of robotics.

After moving it to a new address, run this so links posted on X show the preview picture:

    python3 tools/set_address.py https://name.github.io/robotics-world

Paper data comes from [OpenAlex](https://openalex.org) and [arXiv](https://arxiv.org). Papers belong to their authors; this site only links to them.
