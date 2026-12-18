# Every source used, with what was taken from it

## The fly brain itself
- **Dorkenwald et al. 2024, Nature** — "Neuronal wiring diagram of an adult brain"
  The FlyWire connectome. 139,255 neurons, ~50 million synapses. The wiring we run.
- **Shiu et al. 2024, Nature** — "A Drosophila computational brain model reveals
  sensorimotor processing". The leaky integrate-and-fire equations and parameters.
  Repo: github.com/philshiu/Drosophila_brain_model
- **Schlegel et al. 2024** — whole-brain annotation and cell typing.
  Repo: github.com/flyconnectome/flywire_annotations
  Used to find: sugar, bitter, water, pheromone, olfactory receptor, mechanosensory,
  thermosensory and photoreceptor neurons; Kenyon cells, mushroom body output neurons,
  PAM and PPL1 dopamine neurons, descending neurons, motor neurons.

## Human cortex graft
- **Shapson-Coe et al. 2024, Science** — "A petavoxel fragment of human cerebral cortex
  reconstructed at nanoscale resolution" (H01). 1 cubic millimetre, ~57,000 cells,
  ~150 million synapses. Used for: synapses per connected pair, excitatory fraction.
- **Potjans & Diesmann 2014** — the cortical microcircuit. Used for: layer population
  sizes and the connection probability table.
- **Binzegger et al. 2004** — inhibitory projections are predominantly within-layer.

## Mouse visual cortex graft
- **MICrONS Consortium 2025, Nature** — "Functional connectomics spanning multiple areas
  of mouse visual cortex". >200,000 cells, 0.5 billion synapses. Used for: the general
  wiring rule that neurons with similar visual tuning connect more, regardless of distance.

## Octopus vertical lobe graft
- **Bidel et al. 2023, eLife** — "Connectomics of the Octopus vulgaris vertical lobe".
  Used for: 89.3% simple amacrine / 1.6% complex amacrine cell proportions, sparse
  feedforward innervation, the memory site that carries long-term potentiation, and
  complex amacrine cells providing balancing inhibition.

## Crow executive graft
- **Kersten et al. 2024, eNeuro** — input and output connections of the crow nidopallium
  caudolaterale. Used for: multisensory convergence, efferents to the arcopallium,
  bilateral arcopallial feedback.
- **Stacho et al. 2020, Science** — a cortex-like canonical circuit in the avian forebrain.
  Used for: building the pallium on the cortical microcircuit motif.
- **Wang 2021, Trends in Neurosciences** — 50 years of mnemonic persistent activity.
  Used for: working memory as a reverberatory attractor with slow NMDA synapses.

## Dog reward graft
- **Cook, Prichard, Spivak & Berns 2016, Social Cognitive and Affective Neuroscience** —
  "Awake canine fMRI predicts dogs' preference for praise vs food". Used for: the ventral
  caudate as reward centre, and praise valued at least as highly as food in 13 of 15 dogs.
- Oxytocin receptor density in ventral striatum, cited therein.

## Cetacean graft
- **Butti, Sherwood, Hakeem, Allman & Hof 2009, Journal of Comparative Neurology** —
  Von Economo neurons in cetacean cortex. Used for: a small population of large spindle
  neurons making sparse long-range connections between social and frontal areas.

## Not used, but found and worth knowing about
- **Winding et al. 2023, Science** — the complete larval Drosophila connectome,
  3,016 neurons, 548,000 synapses. Repo: github.com/neurodata/maggot_connectome
  Would be the correct brain for the larval stage. Small and cheap. Do this.
- **Takemura et al. 2023** — MANC, the male fly ventral nerve cord, ~23,000 neurons.
  The fly's spinal cord. Gated behind a neuPrint account.
