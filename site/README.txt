Little Minds — how to run this

You need a web server; the page fetches its data files and browsers block that
for files opened directly.

  cd into this folder, then:
  python3 -m http.server 8000

  then open  http://localhost:8000  in Chrome.

First load pulls about 45 MB and builds a 147,000-neuron brain, so give it
20-30 seconds. Desktop, not phone — it needs a few hundred MB of memory.

Three views, by the links at the top right:
  The Field      the terrarium. Click a creature to follow it.
  Observatory    one chosen creature's brain in 3D, neurons firing. Drag to turn.
  Field Guide    the species, and where every piece of these brains comes from.

See ../BRIEF.md for everything else.
