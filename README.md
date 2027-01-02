# Avin's planets

A portfolio in two parts. First comes who Avin is, with a picture
that a monkey projects from its saucer, and a rocket that flies down to the second part: two small jungle
planets where monkeys in space suits do the work. The workshop holds projects and the library holds notes.

```
npm install
npm run dev
npm run build    # type check, then a static site in build/
npm run budget   # weigh the planets and animals
npm run look     # hold on to the colours, materials and numbers of the look
npm run planets  # find a place for everything on the planets, see below
npm run trial    # let every monkey try every spot, and play two hours of life
                 # one part alone: npm run trial -- ways, spots, pelican or life
```

## Where things are

| Where                                                       | What                                                                                                                                                                                                                                      |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                                                | All the words: the hero, each project and the library. It reads as a plain page without 3D.                                                                                                                                               |
| `src/main.ts`                                               | Panels, addresses such as `#workshop` or `#battle-review`, and the dice button.                                                                                                                                                           |
| `src/steer.ts`                                              | The hand, which makes a drag pull the planets along, and the button that opens the see-through ones, which move, turn, zoom and recenter the planets, and the flat view.                                                                  |
| `src/tour.ts`                                               | On a first visit, the hands that show each gesture and wait for it. `#gestures` shows them again.                                                                                                                                         |
| `src/gallery.ts`                                            | Plays each project's clips and opens its pictures large.                                                                                                                                                                                  |
| `src/contact.ts`                                            | The picture in the hero: it glitches and asks "Contact?" when pointed at, and a click or tap shows the ways to write.                                                                                                                     |
| `src/town/islands/`                                         | One file for each planet, what has to be on them (`features.ts`), where that stands (`layouts.json`, put together in `plan.ts`), extra things that fill the gaps (`decor.ts`), and the list of all of them with every view in `index.ts`. |
| `src/town/planner.ts`                                       | Lays out a planet: bends the ways monkeys take and finds a place for everything. Only `npm run planets` uses it, never the page.                                                                                                          |
| `src/town/globe.ts`                                         | Where the planets are, from which side their far star shines, and how their flat maps are wrapped around them.                                                                                                                            |
| `src/town/bend.ts`                                          | The shader that wraps everything drawn, with light, lamps and the dots of the old game console look.                                                                                                                                      |
| `src/town/glow.ts`                                          | The glow around lamps and screens, the dark corners, and the few colours of the whole picture.                                                                                                                                            |
| `src/town/relief.ts`                                        | The height maps of the ground: hills, craters and cracks.                                                                                                                                                                                 |
| `src/town/sites.ts`                                         | Decks and launch pads on a planet, and the unseen ways and trails that every planet has.                                                                                                                                                  |
| `src/town/ferry.ts`                                         | The timetable of the rocket between the planets: where it is at any time, and who sits in it.                                                                                                                                             |
| `src/town/shuttle.ts`                                       | That rocket itself, with its lid and flames.                                                                                                                                                                                              |
| `src/town/pilot.ts`                                         | The monkey in the saucer that circles both planets.                                                                                                                                                                                       |
| `src/town/host.ts`                                          | The monkey who flies a saucer into the hero, stops, and pulls a lever that projects the picture. It has a scene of its own, measured by where the page has `.picture`.                                                                    |
| `src/town/space.ts`                                         | The balls the planets are made of, and the hero's rocket.                                                                                                                                                                                 |
| `src/town/crowd.ts`                                         | Draws all animals together. `Creature` is what every animal is built on.                                                                                                                                                                  |
| `src/town/banana.ts`                                        | The shape of a banana, for animals (`who.banana`) and for the planets (`b.banana`).                                                                                                                                                       |
| `src/town/clothes.ts`                                       | Shirts, sleeves and dungarees, each following the shape of the chest.                                                                                                                                                                     |
| `src/town/hats.ts`                                          | The baseball cap and the hard hat.                                                                                                                                                                                                        |
| `src/town/props.ts`                                         | Bigger things that animals hold: the toolbox and the watering can.                                                                                                                                                                        |
| `src/town/ease.ts`                                          | Soft starts and stops (`smooth`, `spell`). Use them wherever an animal changes what it does.                                                                                                                                              |
| `src/town/monkey.ts`, `pelican.ts`                          | The animals. `rider.ts` is the macaw in the corner with its own small picture.                                                                                                                                                            |
| `src/town/head.ts`                                          | The pelican's head, bill and eyes, as one skin.                                                                                                                                                                                           |
| `src/town/foot.ts`                                          | The webbed foot of a water bird.                                                                                                                                                                                                          |
| `src/town/wing.ts`                                          | The pelican's wings, as one skin that grows out of its body and bends with each stroke.                                                                                                                                                   |
| `src/town/face.ts`                                          | Models the monkey's face as one smooth skin, and finds the spot on it for eyes and mouth.                                                                                                                                                 |
| `src/town/spots.ts`                                         | Places where any monkey can do a job: the job, its tool, its ladder, how a tail is held there, and the trails to them.                                                                                                                    |
| `src/town/room.ts`                                          | How much room there is around any place, so monkeys go sideways, take their arms in and curl their tails.                                                                                                                                 |
| `src/town/life.ts`                                          | What the monkeys decide by themselves: where to go, also on the other planet, when, and on which way they meet nobody.                                                                                                                    |
| `src/town/ladder.ts`                                        | How monkeys get up a ladder: a hand reaches up and holds on, and then the arms pull.                                                                                                                                                      |
| `src/town/talk.ts`                                          | How two monkeys talk with gestures, or give each other something: who does what, and when.                                                                                                                                                |
| `src/town/items.ts`                                         | Books and bananas that monkeys take along, hand over, put back or eat.                                                                                                                                                                    |
| `src/town/walkers.ts`                                       | Sends monkeys around their rounds, with stops to look at things. Where they are depends only on the time.                                                                                                                                 |
| `src/town/gait.ts`                                          | Turns the time a monkey has walked into how far it got, and back.                                                                                                                                                                         |
| `src/town/index.ts`                                         | Puts it all together: light, clicks, the rise when the page opens and the drawing loop.                                                                                                                                                   |
| `src/town/controls.ts`                                      | Turning, tilting and zooming by touch, mouse, wheel and pad. Zooming out goes back to the middle, and two quick taps bring a planet there.                                                                                                |
| `src/town/looks.ts`, `moods.ts`                             | The materials that everything shares, and the colours the dice switch between.                                                                                                                                                            |
| `src/town/kit.ts`                                           | `Batch`, which merges many small shapes into one mesh, and the palette.                                                                                                                                                                   |
| `src/town/land.ts`, `plants.ts`, `furniture.ts`, `signs.ts` | Parts to build a planet from.                                                                                                                                                                                                             |
| `src/town/terino.ts`                                        | Terino's board with cards on both sides, the rounds that one or two monkeys play there, its two charms, and Biscuit, the robot pup who walks between them and shows with eyes, ears and body what it thinks.                              |
| `src/town/sky.ts`                                           | The colours of space, with its stars.                                                                                                                                                                                                     |
| `src/town/water.ts`                                         | Falling water: the shape of a stream, and the drops and foam around it.                                                                                                                                                                   |

## Flat maps on round planets

Everything on a planet is built, walked and planned on flat maps, and only the shader in `bend.ts` makes it round. Each
planet has three: a band around its middle, and a round map for the top and the bottom. `x` leads around the band and `z`
from north to south. The space between the planets has a map of its own, which stays as it is.

So never subtract two places to see how far apart they are, because they may be on different maps or on both ends of the
band. Use `far`, `towards` and `bearing` from `globe.ts`, and `round` for where something is drawn.

A `Site` puts a deck with all its things somewhere on the planet. What is on it keeps its own
measures.

## Every planet has a layout of its own

`npm run planets` lays out the planets. It takes everything in `islands/features.ts`, bends the ways where monkeys walk
by the planet's style in `scripts/planets.mjs`, and tries places until everything fits: clear of those ways and of each
other, and with a way to every door. Nobody sees the ways. Two lead around the middle and part in some places, so that
something can stand between them. Only low plants and pebbles may grow on them. What comes out is in `islands/layouts.json`, so the page has nothing to work out. The launch site is
always on top.

`npm run planets -- library 12` tries other layouts for one planet, from number 12 on. Run `npm run trial` afterwards,
because a layout can leave a monkey without a way to its work. Then take the next number.

`plot1` to `plot3` are fenced plots with building material, kept for something new. Terino stands where the workshop had its
`plot1`. Its floor grew later, so in `layouts.json` the two ways beside it and `plot2` were moved a little by hand. To build there, give the new thing
that place in `features.ts` instead of the plot.

## Hills and cracks

`relief.ts` says how high the ground is, in two steps. Hills, hollows and craters move the corners of the ground when a
planet is built. Its facets are large (`CUTS`), so that they show the hills from afar. Cracks are too small for that, so
they are a height map, which is drawn in code once and which the shader in `looks.ts` turns into a few flat shades. They
only show up close. Light is never bent by a height map, because an old console couldn't do that.

The ground stays even under decks and other sites, because furniture stands at height 0. Monkeys walk up and down the
hills by `floorOf` in `plan.ts`, on the facets themselves. Put plants on the ground with `rooted` in `land.ts`, so
they stand on a hill and not in it. `land` in `plan.ts` picks a planet's hills and craters.

## What keeps it fast

The planets are drawn with [three.js](https://threejs.org). Every shape is made in code, so there are no model files to
download.

- **Nothing on a planet is its own mesh.** Whatever stands still goes into one of the four batches in `Parts`, so a
  planet costs about six draws however full it is.
- **Animals cost no draws.** They are joints with shapes from `crowd.ts` hung on them, and each kind of shape is drawn
  once for all animals. Fireflies, smoke and light on the water are drawn the same way.
- **What you can't see doesn't move.** A planet's animals stop while it is off screen.
- **Lamplight is worked out, not added.** Lamps stand at even distances around the middle, so the shader knows them without
  a list, and `wild` in `land.ts` hangs a lantern over each. Never add a light from three.js: every pixel on every planet would pay for it.
- **Long faces are cut only as far as the curve needs.** `Batch.fine` does it. A big flat board costs more here than it
  looks.
- **No new materials.** Take one from `looks.ts`. Each new one is another shader to prepare while the page opens.
- **Pixels are big.** The picture is drawn small and enlarged (`PIXEL` in `src/town/index.ts`).
- **Only what is in view is drawn.** `src/town/cells.ts` cuts what stands on the planets into patches and leaves out those out of
  view. In the shadows it leaves out those whose shadow can't fall on anything in view.
- **Nothing is made anew on each frame.** Work things out once, outside the function that moves an animal.

Shadows are drawn again only when the light has turned far enough to see (`SHADE` in `src/town/index.ts`), so the closer the
view, the more often. While someone turns the view that is nearly every frame. The loop runs at half speed until something is touched,
stops while the tab is hidden or a picture covers the planets, and draws fewer pixels on a phone that can't keep up.
Planets are built one at a time, so the page still answers while it opens. Nothing moves by itself when the visitor asks
for reduced motion.

`npm run budget` weighs every planet and animal, and fails when one is too heavy. GitHub runs it on every pull request.

## Changing a planet

1. Add what you want to `src/town/islands/features.ts`: how much ground it takes, the points where monkeys stand, the
   ways between them and the doors to those ways. Build what stands there in `workshop.ts` or `library.ts` in the same
   folder. Then run `npm run planets`.
2. Look at the planet from all sides. Something worth looking at should be in view from each.
3. Run `npm run budget`, `npm run look` and `npm run trial`.

Paint lanterns and lampshades `LIT` from `src/town/kit.ts` in the `glow` batch, so they take the lamp colour of each
colour scheme in `src/town/moods.ts`. Fire and screens keep a colour of their own.
Everything in that batch glows. A material made outside `looks.ts` goes through `shines` or `keeps` from `glow.ts`, or it
would glow like a lamp.

## Adding an animal

A monkey is `new Monkey(crew, { fur: '#8c5230', top: ink.red })` in the `furnish` part of its planet, moved in the
function that part returns. `stroll` in `walkers.ts` sends it around a round.
`look` opens and shuts its mouth and eyes, and pricks up or lowers its ears. Blinking, twitching and bouncing ears happen by
themselves. `grab` puts a hand on something it holds. `work` takes angles for arms at a bench.

For another kind of animal, make a `Creature`, add joints with `joint` and hang shapes on them with `hang`, as
`pelican.ts` does. Only joints can move. An animal that flies between planets belongs with the `roamers` in
`src/town/index.ts`, and in `scripts/budget.mjs`.

## Adding a plant

Plants are in `src/town/plants.ts`, and are put together from the trunks, leaves and leaf clouds in `src/town/foliage.ts`.
A plant grows into one `Growth` and takes its random numbers from `own(rand)`, so that no two are alike and a change to
one never moves the others. `done` takes how far the wind bends the plant at each height, and `Batch.swaying` moves loose
parts such as fruit along with it. Whatever a monkey sits on or hangs from has to stay still. To let it grow wild, add it to `kinds` in `jungle` in `src/town/land.ts`.

## Adding a project

1. Add an `<article id="my-project">` to the workshop in `index.html`, and a link to it in the `.list` above. Its pictures
   and silent MP4 clips go in `.shots`, with a `poster` picture for each clip. Give it an icon of 24 by 24 pixels in
   `src/assets/icons`, shown in the link and beside the title, and its `.facts`: what kind of thing it is, for whom, since
   when, and what it is built with. The kind and the year stand in the link too. Change the count beside the heading.
2. Build its bench in `src/town/islands/workshop.ts` and add it to `benches`: where its label floats, and the point the
   camera centres on.
3. Add a `.tag` link with `data-bench="my-project"` to `#stage` in `index.html`.

## Publishing

`.github/workflows/site.yml` checks every pull request, and publishes `main` to GitHub Pages. In the repository's
settings, under Pages, the source has to be "GitHub Actions".
