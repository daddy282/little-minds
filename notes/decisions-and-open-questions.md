# Working notes — decisions, reasoning, open questions

Kept so that anyone picking this up (including a future Claude) knows *why* things are
the way they are, not just what they are.

---

## Why the brain is event-driven

A full fly brain stepped neuron-by-neuron at 1 ms would be ~139,000 updates per millisecond.
Impossible in a browser. But a real brain is mostly quiet: only a few thousand neurons are
above rest at any moment. So the engine keeps an active list and only touches neurons that
recently received input. A neuron is "parked" the moment its voltage can no longer reach
threshold without new input — that test is exact, not a heuristic, so nothing is lost.

Result: a resting brain costs ~10 ms per simulated second. A brain smelling food costs
~600 ms. That ratio is what makes the whole thing possible.

## Why spike-frequency adaptation was added

It is **not** in the published Shiu model. Without it, driving the real connectome with
sustained sensory input sends the whole brain into runaway excitation — 100,000+ neurons
active, which is a seizure, not behaviour. Real neurons adapt: each spike raises the
threshold, which then decays. Adding it is a departure from the published model and is
marked as such in `brain.js`. Values: +4 mV per spike, 120 ms decay. Found by sweeping.

## Why cortical weights are scaled up

H01 reports that almost every connected pair of cortical neurons shares exactly one synapse.
But our cortex module holds ~3,000 neurons standing in for a region with ~77,000. Each
surviving connection therefore has to carry the drive of the ones left out, or the module
never fires. The unit weight is set so a neuron reaches threshold when the population
feeding it fires at a few hertz — which is the balanced, input-driven regime cortex is
reported to work in.

This is the single most important modelling judgement in the project. If someone later
loads the **real** H01 wiring, this scaling must be removed.

## Why the cortical table is read row = target

The published table's caption is ambiguous. Read one way, layer 4 → layer 2/3 is p=0.0127,
which contradicts the canonical cortical circuit. Read the other way it is p=0.1405, which
reproduces the Douglas–Martin feedforward loop exactly, along with strong L2/3 → L5 and
strong within-layer recurrence. The second reading is correct. This was found as a bug after
the deeper layers refused to fire.

## Why the octopus module has such strong input synapses

Bidel et al. report each simple amacrine cell receives input from only a few axons. For a
cell to fire from two inputs, those synapses must be strong — that is *why* the code is
sparse and selective. So the weight is set by the coincidence requirement, not picked.

## Why bridge strengths are searched, not chosen

Choosing them by hand would make the whole integration a matter of taste. Instead
`calibrate.js` walks the bridges in dependency order and binary-searches each gain until the
population it feeds fires at 1.5–14 Hz. Downstream stages are calibrated with upstream gains
already in place. It is reproducible and it is a real homeostatic principle.

## Why reproduction was asexual at first, and why that was wrong

Cloning with mutation was simpler, and it worked — but after three generations the
Naturalist was still reporting "nothing has drifted far from the founders". Recombination is
what lets a useful change in one family line meet a useful change in another. Mating was
added for this reason. Bridges cross over in blocks rather than gene by gene, which is how
real chromosomes behave and keeps useful combinations together.

## Why energy loss dominated deaths (and the fix)

65% of deaths were starvation, which is wrong — real insects in a flowering meadow mostly
die to predators and parasites. Causes:
- every creature paid a constant metabolic tax with no reserve
- no torpor, so a hungry creature burned energy at full rate while finding nothing
- no satiation, so they paid to keep feeding when full
- predator numbers were fixed regardless of colony size

Fixed with a fat body (real insects have one), torpor at 30% metabolic rate when hungry and
nothing is sensed, satiation above 330 energy, and predator count that scales with the
number of adults. **Not yet verified** — this needs a test run.

## Why the ventral nerve cord was deferred

It would make walking real instead of a gain. But: 1.1 GB download, 23,000 more neurons per
creature (+35% cost), and it only pays off properly if leg joints and ground contact are
also modelled. Otherwise real nerve-cord tissue would drive the same abstract "speed"
number it drives today. Revisit if the project ever moves off the browser.

## The honest uncertainty about integration

The ablation experiment shows that removing the grafts **changes behaviour** and makes the
creatures worse at surviving. It does **not** show what the grafts are computing. They might
be doing something clever, or they might be adding useful drive and variability. The planned
on-page ablation test and signal-flow meter are meant to narrow this down. Until then, the
honest claim is: integrated and functionally load-bearing, purpose unknown.

---

## Open questions

- Does the octopus lobe learn anything the mushroom body doesn't? Both are learning systems;
  nobody has checked whether they specialise.
- Does the dog striatum actually make them social, or just raise their reward gain? The
  social gain and the striatum are confounded right now.
- Is the crow working-memory module holding anything across time, or just relaying? Needs a
  delay task to find out.
- Would the creatures evolve camouflage if colour affected predator detection? Colour is
  currently decoration.
- Can the whole population be moved into one Web Worker without the connectome being copied
  per worker? Memory is the constraint: ~90 MB decoded per copy.

## Things deliberately not done

- No WebGPU. Not guaranteed available, and the fallback costs more than it saves.
- No behaviour written by hand anywhere. If a creature does something, a neuron made it do it.
- Nothing on the page claims data that could not be obtained. Where a module is built from
  statistics rather than copied wiring, the Field Guide says exactly that.
