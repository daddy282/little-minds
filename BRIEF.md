# Little Minds — project brief

A living terrarium of **Aerisprites**: small winged creatures that each run the complete
mapped brain of an adult fruit fly, with extra brain modules grafted in from five other
animals. They hatch, crawl, pupate, fly, forage, pollinate, mate, evolve, and are hunted.

Built December 2026 by Ashmit Badal with Claude. Creature and ecosystem design from
Ashmit's *Aerisprite Ecosystem Field Guide* drawing.

**Live page:** https://claude.ai/artifact/9AHRMC4uSA7jxkxfJy9zmC
(private to the owner's Claude account; this folder is the full independent copy)

---

## 1. What is in this folder

```
little-minds/
├── BRIEF.md              ← this file
├── site/                 the page itself; everything needed to run it
├── build-scripts/        Python that turned raw connectome data into the page's data files
├── experiments/          the headless tests, and their results
├── source-data/          the raw downloaded science data
└── notes/                design decisions, open questions, what to do next
```

### site/ — the running thing (78 MB)

| File | What it is |
|---|---|
| `index.html` | the page: layout, styling, the three views |
| `app.js` | loading, the terrarium view, the 3D observatory, the field guide |
| `brain.js` | **the brain engine** — spiking neurons, learning, genome, mutation, recombination |
| `world.js` | **the ecosystem** — habitat, food web, life cycle, predators, bodies |
| `art.js` | every creature and plant drawn in code |
| `naturalist.js` | the resident analyst that writes plain-language reports |
| `meta.json` | which fly neurons are senses, muscles, learning centres |
| `grafts.json` | the grafted modules: labels, populations, provenance, bridges |
| `calibration.json` | measured bridge strengths + the integration experiment results |
| `connectome.bin` | **the fly connectome**, 138,639 neurons / 15.1M connections, packed |
| `grafts.bin` | the grafted modules' wiring + the bridges into the fly brain |
| `neurons.bin` | 3D position and class of every fly neuron |
| `conn1.txt`, `conn2.txt`, `graft1.txt`, `neuro1.txt` | the same three `.bin` files as base64 text, which is what the page actually loads (the hosting only serves text types) |
| `data-manifest.json` | tells the page which text chunks make up which dataset |

**To run it locally:** you need a web server, because the page fetches files.

```bash
cd site
python3 -m http.server 8000
# then open http://localhost:8000 in Chrome
```

Opening `index.html` by double-clicking will **not** work — browsers block file fetches.

### build-scripts/ — how the data was made

| File | What it does |
|---|---|
| `pack.py` | reads the raw FlyWire connectome, packs it into `connectome.bin` |
| `grafts.py` | **builds all six grafted modules** from published measurements, and the bridges into the fly brain. Every rule carries its source. This is the most important script. |
| `neurons3d.py` | extracts 3D neuron positions for the observatory |
| `addch.py`, `addch2.py` | adds sensory and motor neuron groups (smell, taste, touch, temperature, pheromone, descending neurons) |
| `inspect*.py`, `who.py` | exploration scripts used to find which neurons do what |

Rebuild order if you ever need to: `pack.py` → `addch.py` → `addch2.py` → `grafts.py` →
`neurons3d.py` → `calibrate.js` → base64 the three `.bin` files.

### experiments/ — the tests

| File | What it does |
|---|---|
| `calibrate.js` | **measures** each bridge strength by searching until the population it feeds fires at a normal rate. Output: `site/calibration.json`. |
| `experiment.js`, `experiment2.js` | the integration trials: does a grafted brain survive better than a plain fly brain? |
| `experiment_results.json` | the results |
| `validate.js`, `validate2.js`, `diag*.js`, `spikecount.js`, `t1.js` | brain and world diagnostics |

Run any of them with `node <file>` from the folder above `site/`.

### source-data/ — the raw science (130 MB)

| File | Source | Size |
|---|---|---|
| `Connectivity_783.parquet` | the FlyWire v783 connectome — every connection in the fly brain. Only needed to rebuild `connectome.bin` from scratch; the built version is already in `site/`. | 100 MB |
| `Completeness_783.csv` | the list of all 138,639 neurons | 3 MB |
| `Supplemental_file1_neuron_annotations.tsv` | cell types, classes, sides, 3D positions, **predicted neurotransmitters** | 27 MB |
| `shiu_model.py` | the published brain model this one is based on | small |

---

## 2. What was downloaded, and from where

Everything came from public GitHub repositories. Nothing required an account.

| Repository | What was taken | Used for |
|---|---|---|
| `github.com/philshiu/Drosophila_brain_model` | `Connectivity_783.parquet`, `Completeness_783.csv`, `model.py` | the fly connectome itself and the published neuron equations |
| `github.com/flyconnectome/flywire_annotations` | `Supplemental_file1_neuron_annotations.tsv` | identifying which neurons are sugar, bitter, smell, touch, light, pheromone, temperature, learning centres, dopamine, descending |

Clone them again like this:

```bash
git clone --depth 1 https://github.com/philshiu/Drosophila_brain_model.git
git clone --depth 1 https://github.com/flyconnectome/flywire_annotations.git
```

### Not downloaded — blocked, and why it mattered

| Data | Host | Status |
|---|---|---|
| H01 human cortex wiring (16,087 real neurons) | huggingface.co | blocked; cortex module is built from published statistics instead |
| MICrONS mouse visual cortex | — | too large; module built from the published wiring rule |
| MANC fly nerve cord (23,000 neurons) | neuprint.janelia.org | needs an account token; judged not worth the 1.1 GB |
| MaleCNS v1.0 | storage.googleapis.com | blocked at the network layer |

**Worth getting later:** the larval connectome, `github.com/neurodata/maggot_connectome` —
3,016 neurons, the complete brain of a fly larva. Our larvae currently run the adult brain,
which is biologically wrong, and the real one is 1/27th the size of what we already carry.

---

## 3. What was actually built

### The brain each creature carries

**146,979 neurons**, made of:

- **138,639 fly neurons** — the real FlyWire connectome, 15.1 million connections,
  54.5 million synapses. Not a model of a fly brain; the measured wiring itself.
- **8,340 grafted neurons** across six modules, 892,000 internal connections.
- **117,262 bridge connections** joining the grafts into the fly brain, in 16 named classes.

Plus, per creature: whatever connections evolution has added, and whatever neurons it has
grown that had no ancestor.

### The six grafted modules

| Module | Neurons | Built from | What it adds |
|---|---|---|---|
| human cortex | 3,000 | H01 human temporal cortex statistics + the published cortical microcircuit | general association, layered |
| mouse V1 | 1,200 | MICrONS — the like-to-like wiring rule | vision processing |
| octopus vertical lobe | 2,400 | Bidel et al. 2023 — the measured lobe | a **second learning system**, evolved independently of the fly's |
| crow NCL + pallium | 1,200 | Kersten et al. 2024 + Stacho et al. 2020 | working memory and premotor output |
| dog ventral caudate | 300 | Cook/Berns et al. 2016 — awake dog fMRI | social reward; praise valued like food |
| cetacean spindle neurons | 120 | Butti et al. 2009 | fast sparse social relay |

Every structural rule is recorded with its source in `grafts.json` under `provenance`,
and shown on the page's Field Guide tab. 24 rules in all.

### The engine

Leaky integrate-and-fire, parameters from Shiu et al. 2024 (Nature), with two additions
that are marked in the code:

1. **Spike-frequency adaptation** — without it the full brain runs away into seizure.
2. **Slow NMDA-like synapses** for the working-memory module, per Wang 2021.

It is **event-driven**: only neurons that recently received input are updated, so a quiet
brain is nearly free. This is what makes 147,000 neurons per creature possible in a browser.

### Learning, during one life

- **Mushroom body** — dopamine depresses recently-active Kenyon cell synapses onto their
  output neurons. This is the learning rule measured in real flies.
- **Octopus vertical lobe** — reward potentiates the memory site, as the paper reports.
- **Cortex** — correlation-based Hebbian learning in the layer 2/3 recurrent pool.
- **Structural plasticity** — every so often a brain prunes synapses it is not using and
  sprouts new ones between neurons that keep firing together. It rewires itself while alive.

### Evolution, across generations

Mutation can retune any synapse in the brain, silence or strengthen neurons, grow entirely
new connections, and occasionally grow a **new neuron** wired between a sense and a muscle.
It also moves the 16 bridge strengths, the sensory gains and the muscle gains.

**Bodies grow from brains.** More drive to a muscle group means more legs; stronger smell
genes mean longer antennae. Nothing about a body is set by hand.

**Mating** (added last): two adults that meet while both are ready produce an egg whose
genome is drawn from both, with bridges crossing over in blocks like real chromosomes.

### The world

From the field guide: four named predators each hunting a different part of the life cycle,
six small species each living off its own resource, a humid plant-rich habitat with flowers,
fungi, seeds and sap. Eggs → larva → pupa → adult. The creatures pollinate the flowers that
feed them, which is the role the guide gives them.

---

## 4. The experiments, and what they found

### Does the grafted brain actually help?

Twelve ways of wiring the grafts in, each tested against a plain fly brain, in identical
worlds. Results in `experiments/experiment_results.json`.

| Configuration | Food gathered | Offspring |
|---|---|---|
| fly brain alone | 167 | 3.0 |
| **whole grafted brain** | **242** | **7.5** |

**The grafted brain gathered 45% more food and produced 2.5× the offspring.** The winning
configuration is what every creature now starts with.

Importantly, `motor_only` wiring did worse than the full chain, which means the
sensory → graft → motor path matters, not just the extra drive.

### How were the bridge strengths chosen?

They weren't chosen. `calibrate.js` searched each one until the population it feeds settled
into a normal firing range, the way a nervous system regulates its own activity. Results in
`site/calibration.json`.

### Two real errors found and fixed along the way

1. The cortical connectivity table was being read transposed, which destroyed the canonical
   layer-4-to-layer-2/3 feedforward path.
2. Scaled-down cortical modules need scaled-up synaptic weights, or they never fire at all.

---

## 5. Where things stand

### Done
- The fly connectome running per creature, validated against the published model
- Six grafted modules, all firing, all sourced
- Measured bridge calibration, and the integration experiment
- The Aerisprite ecosystem: life cycle, four predators, six prey, pollination
- The 3D observatory with neurons visibly firing
- The Naturalist
- Fat body, torpor, satiation, scaling predation **(just added, not yet tested)**
- Mating with recombination **(just added, not yet tested)**
- Corpses feeding the fungi, temperature-driven development **(just added, not yet tested)**

### Next, in order
1. **Test and publish** the three changes just added
2. **Real vision** — 77,541 of the 138,639 neurons are optic lobe and currently idle.
   Render what the creature sees and feed it into the real photoreceptor array.
   This is the single biggest unused asset in the project.
3. **Ablation test on the page** — run the same creature with grafts connected and cut, and
   show the difference as a number. Direct proof the brain is doing something.
4. **Neurotransmitter identity** — already in the annotations file, not yet used. Would give
   the brain internal states (hungry, alarmed) rather than pure reflex.
5. **Co-evolving landscape** — flowers passing on nectar, colour, bloom timing
6. **Web Worker** so the brains run off the drawing thread
7. The larval connectome for the larval stage

### Known weaknesses, honestly
- Five of six grafts are built from published statistics, not copied edge by edge
- The modules mostly talk *through* the fly rather than richly to each other
- A gain stands in for the ventral nerve cord, which turns brain commands into stepping
- It is slow: a few world ticks a second
- "Better at surviving" proves they forage better, not that they think more

---

*Notes on specific decisions are in `notes/`.*
