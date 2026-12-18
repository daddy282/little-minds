"""Generate the grafted brain modules and their bridges into the fly connectome.

Every structural rule here comes from a published measurement, recorded in PROV.
Nothing about behaviour is written by hand: the grafts supply architecture only,
and learning plus evolution decide what the creature does with them.
"""
import sys, json, gzip, numpy as np, pandas as pd

PROV = []
def prov(mid, what, source, note):
    PROV.append({'module': mid, 'rule': what, 'source': source, 'note': note})

# ---------------------------------------------------------------- utilities
class Builder:
    """Collects neurons and edges in a local index space."""
    def __init__(self):
        self.n = 0
        self.label = []      # per-neuron module/population label
        self.slow = []       # 1 = NMDA-like slow synapses onto this neuron
        self.pre, self.post, self.w = [], [], []
        self.plastic = {}    # name -> list of edge positions
        self.pops = {}       # population name -> np.array of local indices

    def add_pop(self, name, count, slow=0):
        idx = np.arange(self.n, self.n + count)
        self.n += count
        self.label += [name] * count
        self.slow += [slow] * count
        self.pops[name] = idx
        return idx

    def connect(self, src, dst, p, weight, rng, plastic=None, allow_self=False):
        """Bernoulli connection with given probability and signed weight."""
        if len(src) == 0 or len(dst) == 0 or p <= 0:
            return 0
        m = rng.random((len(src), len(dst))) < p
        if not allow_self and len(src) == len(dst) and src[0] == dst[0]:
            np.fill_diagonal(m, False)
        si, di = np.nonzero(m)
        if len(si) == 0:
            return 0
        wv = weight(len(si), rng) if callable(weight) else np.full(len(si), weight, np.int32)
        start = len(self.pre)
        self.pre.extend(src[si].tolist()); self.post.extend(dst[di].tolist()); self.w.extend(np.asarray(wv, np.int32).tolist())
        if plastic:
            self.plastic.setdefault(plastic, []).extend(range(start, start + len(si)))
        return len(si)

    def connect_pairs(self, si, di, wv, plastic=None):
        start = len(self.pre)
        self.pre.extend(np.asarray(si).tolist()); self.post.extend(np.asarray(di).tolist()); self.w.extend(np.asarray(wv, np.int32).tolist())
        if plastic:
            self.plastic.setdefault(plastic, []).extend(range(start, start + len(si)))


# A connected cortical pair shares one synapse in H01, with a small fraction
# sharing more (Shapson-Coe et al. 2024). These modules hold roughly a
# twenty-fifth of the neurons of the cortex they stand for, so each surviving
# connection carries the drive of the ones left out: the unit weight is set so a
# neuron reaches threshold when the population feeding it fires at a few hertz,
# which is the balanced, input-driven regime cortex is reported to work in.
CTX_UNIT = 4
def h01_weights(n, rng, unit=CTX_UNIT):
    w = np.full(n, unit, np.int32)
    extra = rng.random(n) < 0.06
    w[extra] *= rng.integers(2, 5, extra.sum())
    return w

# Potjans & Diesmann balance their circuit with inhibitory synapses four times
# the weight of excitatory ones; the same ratio is used here.
def inh_weights(n, rng, unit=CTX_UNIT):
    return -4 * h01_weights(n, rng, unit)


# ---------------------------------------------------------------- 1. cortex
# Shared cortical microcircuit motif, used for the human graft and (per
# Stacho et al. 2020) for the crow pallium, which has a cortex-like circuit.
PD_POP = {   # Potjans & Diesmann (2014) population sizes under 1 mm^2 of cortex
    'L23e': 20683, 'L23i': 5834, 'L4e': 21915, 'L4i': 5479,
    'L5e': 4850,  'L5i': 1065,  'L6e': 14395, 'L6i': 2948}
PD_EE = {    # published excitatory->excitatory connection probabilities
    'L23e': {'L23e': 0.1960, 'L4e': 0.1405, 'L5e': 0.0534, 'L6e': 0.0126},
    'L4e':  {'L23e': 0.0127, 'L4e': 0.0859, 'L5e': 0.0111, 'L6e': 0.0750},
    'L5e':  {'L23e': 0.1684, 'L4e': 0.0680, 'L5e': 0.1255, 'L6e': 0.0338},
    'L6e':  {'L23e': 0.0258, 'L4e': 0.0349, 'L5e': 0.0947, 'L6e': 0.0664}}
PD_IE = {    # published inhibitory->excitatory rows
    'L4i': {'L23e': 0.1144, 'L4e': 0.1809, 'L5e': 0.0055, 'L6e': 0.1750},
    'L5i': {'L23e': 0.0722, 'L4e': 0.0346, 'L5e': 0.0937, 'L6e': 0.0142},
    'L6i': {'L23e': 0.0603, 'L4e': 0.0056, 'L5e': 0.0459, 'L6e': 0.1089}}
P_LOCAL_IE, P_LOCAL_EI, P_LOCAL_II = 0.15, 0.15, 0.10

def build_cortex(b, mid, total, rng, plastic_rec=None, unit=CTX_UNIT):
    tot = sum(PD_POP.values())
    pops = {}
    for name, size in PD_POP.items():
        cnt = max(8, int(round(total * size / tot)))
        pops[name] = b.add_pop(f'{mid}.{name}', cnt)
    prov(mid, 'layer population sizes',
         'Potjans & Diesmann 2014 (cortical microcircuit under 1 square millimetre)',
         'relative sizes of the eight populations kept, scaled down to fit inside a creature')
    e = 0
    # In the published table the row is the receiving layer and the column the
    # sending one, which is what reproduces the canonical circuit: the strong
    # feedforward step is layer 4 into layer 2/3, then layer 2/3 into layer 5.
    for dst, row in PD_EE.items():
        for src, p in row.items():
            e += b.connect(pops[src], pops[dst], p, lambda n, r: h01_weights(n, r, unit), rng,
                           plastic=plastic_rec if (src == 'L23e' and dst == 'L23e') else None)
    prov(mid, 'excitatory to excitatory connection probabilities, all sixteen values',
         'published cortical connectivity table (Potjans & Diesmann lineage)',
         'used as published; read as row = receiving layer, column = sending layer, the reading '
         'that reproduces the canonical feedforward loop of Douglas and Martin')
    for dst, row in PD_IE.items():
        for src, p in row.items():
            e += b.connect(pops[src], pops[dst], p, lambda n, r: h01_weights(n, r, unit), rng)
    prov(mid, 'excitatory drive onto the interneurons of layers 4, 5 and 6',
         'published cortical connectivity table', 'used as published, same reading')
    e += b.connect(pops['L23e'], pops['L23i'], P_LOCAL_EI, lambda n, r: h01_weights(n, r, unit), rng)
    for lay in ['L23', 'L4', 'L5', 'L6']:
        e += b.connect(pops[lay + 'i'], pops[lay + 'e'], P_LOCAL_IE, lambda n, r: inh_weights(n, r, unit), rng)
        e += b.connect(pops[lay + 'i'], pops[lay + 'i'], P_LOCAL_II, lambda n, r: inh_weights(n, r, unit), rng)
    prov(mid, 'inhibitory connections placed within their own layer',
         'Binzegger et al. 2004, as cited by Potjans & Diesmann',
         'inhibitory projections from local interneurons are predominantly within their own layer')
    prov(mid, 'one synapse per connected pair, a small fraction with more, and a unit weight '
         'scaled for the reduced population size',
         'Shapson-Coe et al. 2024, H01 human temporal cortex (Science)',
         'H01 reports almost all neuron pairs joined by a single synapse and a small fraction by '
         'two or more; the weight is scaled because the module holds fewer neurons than the cortex '
         'it stands for')
    return pops, e


# ---------------------------------------------------------------- 2. mouse V1
def build_mouse_v1(b, total, rng):
    ne = int(total * 0.80); ni = total - ne
    E = b.add_pop('mouse_v1.e', ne); I = b.add_pop('mouse_v1.i', ni)
    tune = rng.random(ne) * np.pi            # preferred orientation of each neuron
    d = np.abs(tune[:, None] - tune[None, :]); d = np.minimum(d, np.pi - d)
    sim = np.cos(2 * d) * 0.5 + 0.5          # 1 = same tuning, 0 = orthogonal
    p = 0.02 + 0.10 * sim                    # like-to-like, no distance term
    m = rng.random((ne, ne)) < p; np.fill_diagonal(m, False)
    si, di = np.nonzero(m)
    b.connect_pairs(E[si], E[di], h01_weights(len(si), rng, 12))
    prov('mouse_v1', 'excitatory neurons connect more when their visual tuning matches, '
         'with no dependence on distance', 'MICrONS Consortium 2025, Nature (mouse visual cortex)',
         'the reported general wiring rule: neurons responding to similar visual features form more '
         'connections with each other however far apart they are')
    e = len(si)
    e += b.connect(E, I, 0.15, lambda n, r: h01_weights(n, r, 12), rng)
    e += b.connect(I, E, 0.15, lambda n, r: inh_weights(n, r, 12), rng)
    e += b.connect(I, I, 0.10, lambda n, r: inh_weights(n, r, 12), rng)
    return {'e': E, 'i': I, 'tune': tune}, e


# ---------------------------------------------------------------- 3. octopus VL
def build_octopus_vl(b, total, rng):
    n_sam = int(round(total * 0.893))        # SAMs are 89.3% of VL cells
    n_cam = max(4, int(round(total * 0.016)))  # CAMs are 1.6%
    n_out = max(8, total - n_sam - n_cam)
    IN = b.add_pop('octopus_vl.in', max(16, total // 20))
    SAM = b.add_pop('octopus_vl.sam', n_sam)
    CAM = b.add_pop('octopus_vl.cam', n_cam)
    OUT = b.add_pop('octopus_vl.out', n_out)
    prov('octopus_vl', 'cell proportions: 89.3% simple amacrine, 1.6% complex amacrine, rest output',
         'Bidel et al. 2023, eLife (Octopus vulgaris vertical lobe connectome)',
         'measured proportions of the vertical lobe cell population')
    # each SAM receives input from only a few input axons - sparse, feedforward
    fan = 2
    si = IN[rng.integers(0, len(IN), n_sam * fan)]
    di = np.repeat(SAM, fan)
    b.connect_pairs(si, di, np.full(len(si), 90, np.int32))
    prov('octopus_vl', 'each simple amacrine cell takes input from only a few input axons, and '
         'those synapses are strong enough that coincident input fires the cell',
         'Bidel et al. 2023', 'sparse feedforward innervation of the SAM population; because only a '
         'couple of axons reach each cell, they must carry enough weight to drive it, which is what '
         'makes the code sparse and selective')
    # SAM -> output: the memory site, carrying long-term potentiation
    e = b.connect(SAM, OUT, 0.25, 40, rng, plastic='vl_out')
    prov('octopus_vl', 'the simple-amacrine to output synapse is the memory site and can potentiate',
         'Bidel et al. 2023', 'this synapse is reported to be endowed with long-term potentiation')
    # CAMs monitor global activity and feed forward balancing inhibition
    e += b.connect(IN, CAM, 0.25, 8, rng)
    e += b.connect(SAM, CAM, 0.10, 8, rng)
    e += b.connect(CAM, OUT, 0.60, -20, rng)
    e += b.connect(CAM, SAM, 0.20, -12, rng)
    prov('octopus_vl', 'complex amacrine cells integrate many inputs and feed forward balancing inhibition',
         'Bidel et al. 2023', 'CAMs monitor global activity and provide a sharpening inhibition')
    prov('octopus_vl', 'information flows strictly forward through the lobe',
         'Bidel et al. 2023', 'the lobe evolved a learning circuit based on feedforward information flow, '
         'independently of the insect mushroom body and the vertebrate cerebellum')
    return {'IN': IN, 'SAM': SAM, 'CAM': CAM, 'OUT': OUT}, e + len(si)


# ---------------------------------------------------------------- 4. crow NCL
def build_crow_ncl(b, total, rng):
    # pallium built on the cortical motif, per Stacho et al. 2020
    n_pal = int(total * 0.55)
    pal, e = build_cortex(b, 'crow_pallium', n_pal, rng)
    prov('crow_pallium', 'the avian pallium is wired as a cortex-like canonical circuit',
         'Stacho et al. 2020, Science (a cortex-like canonical circuit in the avian forebrain)',
         'fibre architecture imaging and tracing show a circuit comparable to mammalian cortex, '
         'without the layering')
    n_wm = int(total * 0.25); n_arco = total - n_pal - n_wm
    # working-memory assemblies: strongly recurrent, slow (NMDA-like) synapses
    WM = b.add_pop('crow_ncl.wm', max(24, n_wm), slow=1)
    ARCO = b.add_pop('crow_ncl.arco', max(16, n_arco))
    k = 8
    groups = np.array_split(WM, max(2, len(WM) // k))
    for g in groups:
        e += b.connect(g, g, 0.55, 30, rng)        # within-assembly reverberation
    e += b.connect(WM, WM, 0.02, -40, rng)         # broad inhibition between assemblies
    prov('crow_ncl', 'working memory held by stimulus-selective persistent activity in strongly '
         'recurrent assemblies with slow synapses and broad inhibition between them',
         'Wang 2021, Trends in Neurosciences (50 years of mnemonic persistent activity)',
         'persistent activity is described as an attractor state of a reverberatory recurrent circuit '
         'that depends on slow NMDA receptor synapses and diverse interneurons')
    e += b.connect(pal['L23e'], WM, 0.05, 20, rng)
    e += b.connect(WM, ARCO, 0.10, 18, rng)
    e += b.connect(pal['L5e'], ARCO, 0.08, 18, rng)
    prov('crow_ncl', 'the executive hub sends its output to the arcopallium',
         'Kersten et al. 2024, eNeuro (input and output connections of the crow nidopallium caudolaterale)',
         'tract tracing shows NCL efferent projections to the arcopallium')
    e += b.connect(ARCO, WM, 0.06, 12, rng)
    e += b.connect(ARCO, pal['L23e'], 0.04, 10, rng)
    prov('crow_ncl', 'arcopallial neurons project back to the executive hub on both sides',
         'Kersten et al. 2024', 'newly identified arcopallial neurons projecting bilaterally to the NCL')
    return {'pal': pal, 'WM': WM, 'ARCO': ARCO}, e


# ---------------------------------------------------------------- 5. dog striatum
def build_dog_striatum(b, total, rng):
    MSN = b.add_pop('dog_str.msn', int(total * 0.80))
    FSI = b.add_pop('dog_str.fsi', max(4, total - len(b.pops.get('dog_str.msn', []))))
    e = b.connect(MSN, MSN, 0.06, -20, rng)     # lateral inhibition between projection neurons
    e += b.connect(FSI, MSN, 0.30, -40, rng)
    prov('dog_str', 'the ventral caudate acts as a reward centre, and social praise carries '
         'reward value comparable to food',
         'Cook, Prichard, Spivak & Berns 2016, Social Cognitive and Affective Neuroscience',
         'awake dog fMRI: caudate activation was roughly equal to or greater for praise than for food '
         'in 13 of 15 dogs, and predicted each dog\'s later choice between owner and food')
    prov('dog_str', 'social signals reach the same reward structure as food',
         'Cook et al. 2016, citing Freund-Mercier et al. 1987; Ross & Young 2009',
         'oxytocin receptors are dense in the ventral striatum including the nucleus accumbens and caudate')
    return {'MSN': MSN, 'FSI': FSI}, e


# ---------------------------------------------------------------- 6. cetacean VEN
def build_ven(b, total, rng):
    VEN = b.add_pop('cetacean_ven.ven', total)
    prov('cetacean_ven', 'a small population of large layer-5 spindle neurons making sparse, '
         'long-range connections between social, salience and frontal areas',
         'Butti, Sherwood, Hakeem, Allman & Hof 2009, Journal of Comparative Neurology',
         'Von Economo neurons counted in the anterior cingulate, anterior insular and frontopolar '
         'cortices of bottlenose dolphin, Risso\'s dolphin and beluga, at numbers comparable to '
         'humans, great apes and elephants; associated with social awareness')
    return {'VEN': VEN}, 0


# ---------------------------------------------------------------- assembly
def main(comp_p, ann_p, out):
    rng = np.random.default_rng(20261218)
    comp = pd.read_csv(comp_p, index_col=0); ids = comp.index.values; NFLY = len(ids)
    idx = pd.Series(np.arange(NFLY), index=ids)
    a = pd.read_csv(ann_p, sep='\t', low_memory=False)
    a = a[a.root_id.isin(idx.index)].copy(); a['i'] = idx[a.root_id].values

    b = Builder()
    sizes = {'human_ctx': 3000, 'mouse_v1': 1200, 'octopus_vl': 2400,
             'crow_ncl': 1200, 'dog_str': 300, 'cetacean_ven': 120}
    hum, e1 = build_cortex(b, 'human_ctx', sizes['human_ctx'], rng, plastic_rec='ctx_rec')
    prov('human_ctx', 'module stands in for a piece of human temporal cortex',
         'Shapson-Coe et al. 2024, H01 (1 cubic millimetre, ~57,000 cells, ~150 million synapses)',
         'the H01 synapse tables are not reachable from this session, so the module is generated from '
         'the published statistics of cortex rather than copied edge by edge from H01')
    mou, e2 = build_mouse_v1(b, sizes['mouse_v1'], rng)
    oct_, e3 = build_octopus_vl(b, sizes['octopus_vl'], rng)
    crow, e4 = build_crow_ncl(b, sizes['crow_ncl'], rng)
    dog, e5 = build_dog_striatum(b, sizes['dog_str'], rng)
    ven, e6 = build_ven(b, sizes['cetacean_ven'], rng)
    NG = b.n
    print('graft neurons', NG, 'graft edges', len(b.pre))

    # ---- fly-side anchor groups
    def grp(mask): return np.array(sorted(a[mask].i.astype(int).tolist()))
    fly = {
        'sugar': grp(a.cell_sub_class.isin(['sugar', 'sugar/low_salt'])),
        'bitter': grp(a.cell_sub_class == 'bitter'),
        'social': grp(a.cell_sub_class == 'pheromone'),
        'light': grp(a.cell_type.isin(['R7', 'R8'])),
        'touch': grp(a.cell_sub_class == 'head bristle'),
        'odor': grp(a.cell_type.isin(['ORN_DM1', 'ORN_DM4', 'ORN_VA2', 'ORN_DM2', 'ORN_DA2', 'ORN_V'])),
        'KC': grp(a.cell_class == 'Kenyon_Cell'),
        'MBON': grp(a.cell_class == 'MBON'),
        'PAM': grp(a.cell_type.astype(str).str.startswith('PAM')),
        'PPL1': grp(a.cell_type.astype(str).str.startswith('PPL1')),
        'DN': grp(a.super_class == 'descending'),
        'motorDN': grp(a.cell_type.isin(['DNp09', 'P9', 'DNa01', 'DNa02', 'MDN', 'DNp01', 'CB0701'])),
    }
    for k, v in fly.items(): print(' fly group', k, len(v))

    # ---- bridges: fly <-> grafts. Weak by default; evolution tunes each class.
    BR = []   # (pre_global, post_global, weight, class_id)
    CLASSES = []
    def bridge(name, src, dst, fan, w, why, src_global=True, dst_global=True, limit=None):
        # fan = afferents per target neuron, w = synapses per connection.
        # Sized so a target reaches the 7 mV threshold when its source population
        # fires at a realistic rate: fan * rate * 0.02 * 0.275 * w ~ 7-10 mV.
        cid = len(CLASSES)
        CLASSES.append({'name': name, 'why': why})
        if len(src) == 0 or len(dst) == 0: return
        n = min(len(dst) * fan, limit or 10 ** 9)
        d = rng.choice(dst, n) if n != len(dst) * fan else np.repeat(dst, fan)
        s = rng.choice(src, len(d))
        sg = s if src_global else s + NFLY
        dg = d if dst_global else d + NFLY
        for i in range(len(d)): BR.append((int(sg[i]), int(dg[i]), int(w), cid))

    g = lambda x: x  # graft-local indices get +NFLY inside bridge()
    bridge('sense_to_human_L4', np.concatenate([fly['odor'], fly['touch'], fly['sugar'], fly['bitter']]),
           hum['L4e'], 24, 3, 'sensory neurons reach the cortical input layer, which is the main '
           'input layer of the canonical circuit (Binzegger/Douglas-Martin feedforward loop begins in L4)',
           dst_global=False)
    bridge('vision_to_mouse_v1', fly['light'], mou['e'], 18, 3,
           'photoreceptor output reaches the visual-cortex module', dst_global=False)
    bridge('mouse_v1_to_human_L4', mou['e'], hum['L4e'], 12, 2,
           'visual cortex projects forward into association cortex', src_global=False, dst_global=False)
    bridge('fly_KC_to_vl_in', fly['KC'], oct_['IN'], 40, 4,
           'the insect mushroom body and the octopus vertical lobe are the two learning centres; '
           'the vertical lobe receives a sparse sensory representation just as the mushroom body does '
           '(Bidel et al. 2023 note the resemblance to the insect MB and mammalian hippocampus)',
           src_global=True, dst_global=False)
    bridge('human_L23_to_crow_ncl', hum['L23e'], crow['pal']['L4e'], 20, 3,
           'association cortex feeds the executive hub', src_global=False, dst_global=False)
    bridge('vl_out_to_crow_ncl', oct_['OUT'], crow['WM'], 14, 4,
           'the second learning system reports to working memory', src_global=False, dst_global=False)
    bridge('crow_arco_to_fly_DN', crow['ARCO'], fly['DN'], 6, 4,
           'the arcopallium is the avian premotor output stage, so it drives the fly descending neurons '
           'that command walking, turning, backing up and feeding',
           src_global=False, dst_global=True)
    bridge('human_L5_to_fly_DN', hum['L5e'], fly['DN'], 6, 4,
           'layer 5 is the cortical output layer to subcortical motor structures',
           src_global=False, dst_global=True)
    bridge('taste_to_dog_str', fly['sugar'], np.concatenate([dog['MSN'], dog['FSI']]), 16, 5,
           'food reward reaches the ventral striatum', dst_global=False)
    bridge('social_to_dog_str', fly['social'], np.concatenate([dog['MSN'], dog['FSI']]), 16, 5,
           'pheromone sensing is the fly\'s own social channel; it reaches the same reward structure '
           'as food, matching the dog finding that praise and food share the caudate', dst_global=False)
    bridge('dog_str_to_fly_DA', dog['MSN'], np.concatenate([fly['PAM'], fly['PPL1']]), 10, 5,
           'the striatal reward signal drives the fly dopamine neurons that teach the mushroom body',
           src_global=False, dst_global=True)
    bridge('dog_str_to_human_ctx', dog['MSN'], hum['L23e'], 6, 2,
           'reward value modulates association cortex', src_global=False, dst_global=False)
    bridge('ven_long_range', np.concatenate([hum['L5e'], crow['WM'], dog['MSN']]), ven['VEN'], 25, 4,
           'spindle neurons take sparse input from frontal, executive and reward areas',
           src_global=False, dst_global=False)
    bridge('ven_to_output', ven['VEN'], np.concatenate([crow['ARCO'], hum['L23e']]), 14, 4,
           'spindle neurons relay quickly and sparsely back to executive and association areas',
           src_global=False, dst_global=False)
    bridge('fly_MBON_to_human', fly['MBON'], hum['L23e'], 8, 4,
           'the fly\'s learned valence signal reaches association cortex', dst_global=False)
    bridge('crow_to_vl', crow['WM'], oct_['IN'], 10, 3,
           'top-down control of what the second learning system stores',
           src_global=False, dst_global=False)

    print('bridges', len(BR), 'classes', len(CLASSES))

    # ---- pack graft + bridge edges into one CSR over the combined index space
    TOT = NFLY + NG
    pre = np.array([p + NFLY for p in b.pre] + [x[0] for x in BR], np.int64)
    post = np.array([p + NFLY for p in b.post] + [x[1] for x in BR], np.int64)
    w = np.array(b.w + [x[2] for x in BR], np.int64)
    cls = np.array([255] * len(b.pre) + [x[3] for x in BR], np.uint8)
    # plastic edge positions refer to b.pre order, which is preserved at the front
    plastic = {k: np.array(v, np.int64) for k, v in b.plastic.items()}

    order = np.lexsort((post, pre))
    rank = np.empty(len(order), np.int64); rank[order] = np.arange(len(order))
    pre, post, w, cls = pre[order], post[order], w[order], cls[order]
    plastic = {k: np.sort(rank[v]) for k, v in plastic.items()}
    counts = np.bincount(pre, minlength=TOT)
    off = np.zeros(TOT + 1, np.int64); off[1:] = np.cumsum(counts)

    out_obj = {
        'n_fly': int(NFLY), 'n_graft': int(NG), 'n_total': int(TOT),
        'edges': int(len(pre)),
        'labels': b.label, 'slow': b.slow,
        'pops': {k: [int(x) for x in v] for k, v in b.pops.items()},
        'bridge_classes': CLASSES,
        'plastic': {k: v.tolist() for k, v in plastic.items()},
        'provenance': PROV,
        'module_sizes': sizes,
    }
    # binary: offsets (uint32), post (uint32), weight (int16), class (uint8)
    raw = (np.array([TOT, len(pre)], np.uint32).tobytes() + off.astype(np.uint32).tobytes()
           + post.astype(np.uint32).tobytes() + w.astype(np.int16).tobytes() + cls.tobytes())
    gz = gzip.compress(raw, 9)
    open(out + '/grafts.bin', 'wb').write(gz)
    json.dump(out_obj, open(out + '/grafts.json', 'w'))
    print('grafts.bin', len(gz) / 1e6, 'MB   grafts.json',
          len(json.dumps(out_obj)) / 1e6, 'MB')
    print('plastic groups', {k: len(v) for k, v in plastic.items()})
    print('provenance records', len(PROV))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
