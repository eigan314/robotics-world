# Robotics World

An explorable 3D world of robotics papers. Each island is a field and each building is a real paper.
Building height follows citation count. Buildings under construction are new arXiv papers.

Run it from this folder, then open http://localhost:4173

    python3 -m http.server 4173

Refresh the papers (uses OpenAlex and arXiv, takes a few minutes). Delete `tools/.cache` first to refetch citations:

    python3 tools/fetch_papers.py

It is a static site: to publish, upload this folder to any static host.
Fields, names and colors are at the top of `main.js`. Search terms per field are at the top of `tools/fetch_papers.py`.
Fields are assigned by matching words in paper titles, so expect a few odd placements.
Three.js and fonts load from public CDNs.

After moving it to a new address, run this so links posted on X show the preview picture:

    python3 tools/set_address.py https://name.github.io/robotics-world

Add `?tour` to the address to play a 15-second tour on a loop, for screen recording.

Paper data comes from [OpenAlex](https://openalex.org) and [arXiv](https://arxiv.org). Papers belong to their authors; this site only links to them.
