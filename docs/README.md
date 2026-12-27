# Ocean Bridge front-end demo

Static web app (HTML, CSS, JavaScript; no build step) with four screens:

1. **Priority map**: coastal segments in Jeju or Da Nang, coloured by priority (P0 to P3) and status.
2. **Detection review**: boxes from the detector; a person confirms, retypes, drops false positives or merges duplicates, then approves.
3. **Routes & tasks**: suggested visit order from the depot for verified segments, task assignment, and measured kg after collection.
4. **Citizen clean-ups**: plogging events, before/after photo proof, staff review and points.

The status strip at the top follows the plan: not observed, candidate, verified, planned, collected.

## Run

Open `index.html` in a browser, or serve the folder (for example `python -m http.server` inside `docs/`).
The map needs internet access (Leaflet and CARTO/OpenStreetMap tiles).

## Data

Everything runs on sample data in `data.js` and is saved in the browser (localStorage). "Reset demo data" in the sidebar restores it.
Map points are approximate; counts, dates, events and points are made up for the demo.

## Connect the detection server

In **Detection review**, open "Use the team's detection server", set the address of the FastAPI app (default `http://127.0.0.1:8000`),
choose an image and press **Upload and detect**. It calls `POST /api/observations` and `POST /api/observations/{id}/detect`
and shows the returned image and boxes. Class names follow the server: PET bottle, Polystyrene/Styrofoam, Net, Buoy, Other.

## Image credits

The overview background and the clownfish are made from free Unsplash photos (Unsplash License), colour-graded and composited in `img/comp.py` and `img/fish.py`:
- coral split shot: photo-1719754522656-10b30c29b598
- rock split shot: photo-1641149751809-abb6c11c5a45
- clownfish: photo-1779122626145-284aeb796d84
