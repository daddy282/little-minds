Warning: fs was declared with const; use let for reassignable variables.
# Little Minds

An interactive Aerisprite ecosystem simulation. Each creature runs a connectome-based fruit-fly brain with additional brain modules; the project combines the browser simulation, its generated data, source data, build scripts, experiments, and design notes.

## Run the simulation

The browser app is in [`site/`](site/). Serve that directory over HTTP so the browser can fetch its data files:

```bash
cd site
python3 -m http.server 8000
```

Open <http://localhost:8000> in a desktop browser. The first load fetches about 45 MB and may take 20–30 seconds. Opening `site/index.html` directly as a file will not work because browsers block its data fetches.

## Repository map

- `site/` — browser app, generated connectome and graft data, and the text chunks loaded by the page.
- `build-scripts/` — Python tools used to pack and inspect the datasets and build grafts.
- `source-data/` — included source datasets and the published model code.
- `experiments/` — JavaScript simulation experiments, diagnostics, and recorded results.
- `notes/` — modelling decisions, provenance notes, and open questions.
- `design/` — visual references and screenshots.
- [`BRIEF.md`](BRIEF.md) — detailed project description and history.

## Continue development

The page and experiments use browser JavaScript and Node.js respectively. Run an experiment from the repository root, for example:

```bash
node experiments/validate.js
```

The Python build scripts use NumPy and pandas; `source-data/shiu_model.py` additionally imports Brian2 and joblib. Install the optional build dependencies with:

```bash
python3 -m pip install -r requirements-build.txt
```

The FlyWire `Connectivity_783.parquet` dataset is included under `source-data/` for rebuilding `site/connectome.bin` from scratch. The already-generated files required to run the browser app are also included under `site/`. See [`BRIEF.md`](BRIEF.md) for the original data sources, rebuild order, experiments, and project roadmap.

## Data and licensing

The project brief records public-source provenance for the included data. Keep those attributions with any reuse. No project-level license has been selected yet, so this repository does not grant permission to reuse project code or bundled assets beyond rights provided by their respective authors and data sources.
