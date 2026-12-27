# Earthfall · a million beginnings

An early playable, deterministic flat-earth isekai survival simulation. Year zero contains exactly **1,000,000 total individuals across humans, hares, deer, wolves and bears combined**, distributed across 37 regions for every seed. All five species start with nonzero populations. All human knowledge, tool sets, shelter capacity and magic users start at zero.

**Open `index.html` directly in a modern browser.** No build, package installation, account, assets, credentials or service is needed. The same files can be served from a GitHub Pages repository root when you choose to deploy. Nothing has been published or deployed. All runtime URLs are relative; the application makes no API/network calls. A Content Security Policy disables outbound connections.

## Play

- Click or tap a hex to select its tribe, then **Enter region** to see sampled life. **Back to atlas** or Escape leaves the view; previous/next buttons browse regions. Exact regional counts for all five species and magic carriers remain visible above the scene.
- The default rate is **one real second = one simulated year**. Pause, step a year, or choose 5×, 20× or 100×.
- Choose **Forage**, **Learn** or **Guard** for a selected tribe. This is a deterministic regional rule change, not an LLM agent. Learn accelerates knowledge at increased food demand; Guard reduces predation and improves combat strength; Forage reduces food demand.
- Change the map overlay between biomes, humans, knowledge, magic and fire. Use +/− to zoom and drag to pan. Mobile pages scroll normally while the map is fitted.
- Space pauses/resumes outside form controls. Focus the map and use arrow keys to cycle regions; Enter opens the region view; Space selects. +/− zoom when the map is focused. Native buttons, selects and dialogs also support keyboards and touch.
- Population and extinction charts include a recent-sample data table. The event chronicle keeps the most recent 120 events. Global extinction years and regional skill discoveries are permanent records.
- New world accepts an unsigned 32-bit seed. The same seed and same priorities applied at the same simulated years reproduce the same state under the same code release. Opening views, frame rate and visual motion have no effect on simulation RNG or replay.

**Region illustrations:** at most 12 human and 8 of each animal species (44 total) represent the aggregate cohorts. Samples are capped by each living count; extinct species have no sprites. Rare magic carriers are deliberately overrepresented for visibility, marked with purple halos, and included within the human sample and census. Sprites are not additional beings, have no individual lives, and do not feed, breed, die, or consume resources. Walking, hunting and fleeing are illustrative loops, not simulated encounters, pathfinding or kill records. Human hunting requires hunting practice and living deer; predator chases require living prey. Fire triggers fleeing; rain and flames use the latest stored regional conditions (normally winter after a full annual step).

The illustration uses its own unsaved visual time and deterministic positions, never simulation RNG. Simulation pause also freezes the scene; **Pause illustration** stops only its motion. Reduced-motion preferences start samples still. Empty regions retain terrain/weather and a zero census, with no ghost population. SVG scenes scale with desktop/mobile layouts and allow normal vertical touch scrolling.

There is no win condition or direct character control. This is an observation sandbox with regional priorities, not an individual-person survival RPG.

## Local time, saving and returning

There is **no live shared server**. Nothing runs while the page is closed. The application stores a timestamp, current simulation state, RNG state, speed, pause state and fractional/unprocessed year debt in browser storage.

On return, elapsed real seconds × saved speed are added to the debt. Each animation frame processes at most 12 years and roughly 8 ms of simulation work, then yields to input and rendering. A progress notice shows pending years. Pause interrupts the replay and stops new time accrual, including while closed. Existing debt remains saved. Resume continues it. A single slow year may exceed the target time budget on old devices. Floating-point residue within 0.000000001 year of a whole-year boundary is snapped to that boundary, so ten 100 ms frames complete the same year as one 1000 ms frame.

No approximation replaces elapsed years: the ordinary deterministic transition runs for each year. Large backlogs can take minutes. The safety ceiling is one billion pending years and one billion simulated years; clock gaps beyond that ceiling are clamped. This is a numerical guard, not a practical target. Clock rollback adds no time until the last saved wall-clock timestamp is reached again. Changing the system clock forward advances the local world.

- **Autosave:** every five seconds, plus page hide/close when the browser delivers those events. A crash can lose recent progress; it cannot guarantee delivery of the close event.
- **Save:** writes a separate manual checkpoint as well as the autosave.
- **Restore:** replaces active progress with that checkpoint after confirmation. Elapsed time since its timestamp is replayed unless the checkpoint was paused. To preserve an exact scene, pause before saving.
- **Export / Import:** portable JSON, including clock and pending debt. Import is validated before replacing anything; maximum 5 MB. A long-ago exported running world catches up on import.
- The manual checkpoint survives New world. An unreadable autosave is protected from automatic overwriting; explicitly Save, Import, or start a New world to replace it.
- Use **one tab per world**. A storage event from another tab pauses this tab and blocks automatic overwriting. This is a basic conflict guard, not concurrent editing support.
- Browser storage is tied to its origin/profile, not a GitHub account. Clearing site data erases it. Private browsing and direct `file:` pages may limit or disable storage depending on the browser. Errors are visible; JSON export remains available. A save made on a local file does not automatically move to a hosted page.

## What is actually simulated

`sim.js` is a pure, synchronous model. It uses a seeded 32-bit PRNG and stochastic rounding of cohort counts. It does not use `Math.random`, wall-clock time, browser APIs, prompts, or agents. One step is one year, with four seasonal ecological updates followed by annual aging, births, learning, ordinary migration and conflict.

### Humans and resources

Each region contains 101 integer human cohorts (ages 0–100). The initial million is shared by humans and all four animal species, proportionally to the existing seeded regional ecology weights. Counts are rounded down, then remaining individuals go to the largest integer remainders, with ties resolved by region order then species order (humans, hares, deer, wolves, bears). Each regional species count is spread evenly across its initial age range, assigning age remainders youngest first; humans begin at ages 0–55. This allocation consumes no extra random numbers. Food and water are numeric stocks in arbitrary units. Seasonal rain, a regional spring coefficient, temperature, vegetation, fire and wildlife consumption affect availability. Foraging supplies food from year zero; learned hunting removes deer and adds food. Food and water shortfalls cause deaths. Disease prevalence responds to population density, rain, random outbreaks and learned fire/magic. Winter exposure, predators, fire, old age and conflict also remove people.

Deaths occur in a fixed sequence and are attributed to the cause that removed the cohort members. Annual newborns depend on the remaining 18–40 cohorts, assumed half female, food/water sufficiency and disease. Human baseline births use 0.205 births per assumed fertile female per year before modifiers. There are no individual sexes, couples, pregnancies, genetics or family trees. The oldest age cohort dies. Every remaining cohort moves forward one year.

### Wildlife

Hares, deer, wolves and bears have separate integer age cohorts, maturity ages, finite lifespans and resource/capacity-limited births. Hares/deer graze the shared food stock and reduce vegetation. Wolves/bears remove prey; scarcity increases predator mortality. Humans hunt deer. Fire and baseline mortality affect wildlife. Wildlife thirst, infection and thermal exposure are not separate states in this MVP; human disease and water dynamics are more detailed. Wildlife food calculations and feeding allocations are simplified rather than a calorie-conserving food web.

Zero populations have no breeding adults. An empty human region can be settled by surviving neighbors through migration; wildlife does not migrate. There is no species creation or hidden population floor. Global extinction cannot reverse and is recorded once.

### Ordinary migration

Once per year, after demography and learning, humans may move to one adjacent region with less food/water stress. Stress is the worse of the last season's food/water shortfall and crowding beyond a rough support ceiling of `40000 × min(fertility, spring)`. An empty region has no resident stress. A difference greater than 0.05 permits movement: the proposed count is rounded down from `source population × 0.02 × stress difference`, so at most 2% leave annually and tiny groups may not move.

The least-stressed eligible neighbor is selected, with region ID breaking ties. Incoming slots are the nonnegative whole-person minimum of unused support capacity, remaining food × 4 and remaining water × 4 (one season at 0.25 units per person). Zero-capacity or depleted destinations receive nobody. Sources reserve shared slots in region order, so multiple neighbors cannot overbook a destination. Outgoing people do not free new slots in the same pass. These are conservative eligibility estimates, not forecasts or resource consumption; reserves are consumed by the usual seasonal model.

All decisions use one snapshot. New arrivals cannot move onward or relay knowledge in the same migration pass. Each transfer subtracts and adds exactly the same integer count at each age; proportions are rounded down and residual people are assigned youngest first. Carriers are selected by a rounded proportional share, bounded by the available humans/carriers, then subtracted and added exactly. Their individual ages are unknown, so their age distribution is an approximation; no carriers or people are created by movement. Fire, tools, shelters, wildlife and resource stocks remain in place.

Knowledge travels only when people do: a receiving region mixes its remaining residents' skill values with migrants' source values, weighted by population and bounded to [0, 1]. This can dilute knowledge as well as spread it. An empty destination's fading knowledge has zero resident weight. Migrants represent their source's average practice, including magic lore even when no carrier is in that group; this is not individual skill inheritance. Discovery records remain regional historical milestones. Captive transfers remain separate and can impart magic knowledge only when a carrier actually moves.

Migration uses no random draws or persistent scheduling state. Existing version-1 saves load without rewriting populations, cohorts, RNG or previous transfer counts. New optional counters distinguish ordinary migration from captures; combined arrivals/departures still account for both. Continued play and offline catch-up run the same revised yearly transition. Future trajectories can differ from those produced by the older code; replay is deterministic within the revised model.

### Learning and magic

Hunting and fire begin as slow cumulative practice; fire knowledge gates shelter learning, and hunting gates tool learning. Large, well-fed populations learn faster. Priority and collapse modify learning. At 20% knowledge, skills are marked as discovered and shelter/tool production becomes possible. Below that threshold, partial hunting/fire practice already has graduated benefits. Shelter represents how many people can be protected; tools are aggregate equipment sets. There are no placed buildings, cities, construction inventories, agriculture or complex technology trees. Equipment decays and fires damage shelter. A tiny population loses knowledge, and empty regions' knowledge fades.

New natural magic opportunities open at a seed-derived year between **50 and 90**. The first carriers generally emerge in **years 50–100** in surviving fresh worlds; this is a tuned onset, not a historical or genetic model and not a hard deadline. After the opening, newborn mutations use approximately 0.000035 per birth (about 1 in 28,571), stochastically rounded. A region also has a yearly latent-awakening probability of `min(0.35, eligible non-carriers × 0.00002)`, producing at most one extra carrier. Both routes mark existing living humans, bounded by the non-carrier population; neither adds people. Tiny populations may wait much longer or die without magic. Dead worlds cannot awaken anyone.

Opportunities remain open after the window, so populated **legacy v1 saves** can discover magic even with no births, without new required save fields or resetting stored populations/RNG. Existing early carriers in old saves are retained. Import itself leaves model state unchanged; subsequent years follow the updated rules. Future trajectories differ from the previous release, while replay and interrupted catch-up remain deterministic within this release.

Carriers are an aggregate subset of regional humans, not independent objects or separate age cohorts. Aggregate human mortality and an additional 3.5% annual attrition remove carriers. Local practice with living carriers grows magic knowledge, which gradually reduces disease mortality. Lore may also arrive with migrants or peaceful exchanges, but knowledge without living carriers gives no magic protection.

Tribe priorities shape reactions: **Learn** tribes study faster and may exchange 8% of a positive neighboring magic-knowledge gap; these exchanges move no people and do not create carriers. **Guard** tribes avoid initiating magic raids and retain their defensive advantage. **Forage** tribes may raid adjacent living carriers. Contact/raid opportunities use a 5.5% annual chance per eligible initiating tribe and select one neighboring carrier region. Tool knowledge, guarding, population and trained magic affect battle strength and casualties. Combat also reduces carriers. Captives move with real human age cohorts; ages approximate the source distribution and transfers conserve humans and carriers. The atlas displays magic alongside fire, and region view explains the selected tribe's current reaction. Regional tribes have fixed names; these priority rules are not a full diplomacy, persistent territorial conquest or political hierarchy system.

### World, sky and weather

37 adjacent hex regions form an invented land disc, with meadow, woodland, steppe, highland and wetland biomes. These are broad resource coefficients, not real geography or a physical flat-earth claim. Each year includes spring, summer, autumn and winter, with rain and temperature variations. Thunderstorms can produce lightning, which can ignite vegetation. Fire damages people, animals, vegetation and shelters and can spread to adjacent regions; rain suppresses it.

The visible sun and moon are **illustrative orbital markers**, not a physically modeled astronomical system. Seasons affect the simulation; day/night, eclipses, tides and moon effects do not. Thunder/rain/lightning are recorded regional weather. Region view illustrates stored rain and fire; a static bolt marks recorded lightning without flashing. These visuals do not run new weather updates. No sound is included.

### History and narration

Charts retain the origin and current sample, thinning older points at increasing intervals to stay below 300 samples. They use a linear population scale, so small wildlife populations can be visually dwarfed by hares. The table and census preserve exact displayed counts. The extinction ledger is retained even after an old event rolls out of the chronicle.

The yearly snapshot is a **labeled deterministic summary**, not an LLM. It includes the number of ordinary migrants when nonzero; regional details separate migration from captive arrivals/departures. One global migration chronicle entry summarizes each year with movement. There is no configured LLM service or credential handling in this prototype. Simulation never depends on generated text. Any future narration service should receive read-only snapshots through an optional integration.

## Limitations worth knowing

All quantities and rates are invented, uncalibrated approximations. **This is not a scientific ecological, demographic or historical prediction.** Cohort stochastic rounding is not a binomial sampler. Resource conservation, age-dependent fertility, pathogen transmission, predator diets, seasonal migration and social evolution are simplified. Human fertility uses the last seasonal sufficiency as a rough modifier. Some seeds rapidly lose deer under combined human/predator pressure. Long-term populations can settle into artificial equilibria.

Only 37 regions and five species are modeled. Ordinary migration is a modest annual response to local resource pressure, not seasonal travel, family decisions or travel-time simulation. Stable region-order allocation favors earlier regions when destinations are constrained. Rare magic is pooled rather than attached to individual ages. There is no player avatar, individual pathfinding, simulated individual combat, map terrain editing, multiplayer, background worker, service worker, cloud sync or live narration. The hosted page itself must be available to load after closing; local-file use needs no server. Static asset caching is left to the browser.

## Tests

With an existing Node 18+ installation, run from this directory:

```sh
node --test tests/*.test.cjs
```

No `npm install` or dependency download is needed. Tests cover the exact combined starting million, nonzero species and zero technology across 106 seeds; proportional allocation and seeded determinism; a deterministic 100-year trajectory; age/breeding; shortages/disease; wildlife feeding/predation; seasonal fire spread; discovery and crafted capacity; rare magic/conflict; extinction without spontaneous return; long-run invariants; save/restore RNG fidelity; malformed imports; bounded catch-up; interruption and resaving debt; speed, pause and clock rollback. UI integration tests execute the real scripts and handlers in a small local DOM/storage/clock harness, including selection, chart modes, save/restore, failed storage and import protection.

Region/magic regressions cover onset across 24 varied seeds, late saves with no births, extinct worlds, human budgets and bounded carriers, peaceful exchanges versus raids, read-only frozen-state sampling, bounded sample subsets, conditional hunts/weather, region entry/exit, keyboard and button navigation, pause/step, reduced motion, exact census, magic/fire visibility, world replacement, and identical multi-year replay under different animation frame cadences.

Migration regressions exercise exact per-age and carrier conservation, stationary equipment/fire/resources, relative food/water pressure, adjacent destinations, capacity competition, empty and tiny populations, no same-year relays, bounded migrant-only knowledge, zero-captive clashes, 120-year birth/death/movement accounting, global extinction, legacy save compatibility, interrupted catch-up and yearly UI counts.

The Node UI harness is **not a real browser renderer**. It verifies behavior and DOM outputs, not visual layout, touch hardware, browser download prompts or every browser's `file:` storage policy. Those should receive a quick desktop/phone check before you deploy.

## Files

- `index.html`, `style.css`: responsive accessible shell, no external assets or fonts.
- `sim.js`: deterministic cohort and ecology model, usable in browsers and Node.
- `storage.js`: versioned save validation and elapsed-time accounting/chunk processing.
- `region-view.js`: pure read-only sampling, illustrative movement and tribe-reaction descriptions.
- `app.js`: SVG atlas/region/chart rendering, controls, browser persistence and scheduling.
- `tests/*.test.cjs`: local Node model, storage and UI integration tests.

No deployment configuration is needed beyond selecting this directory as your static site root. Review and publish only when you are ready.
