---
paths:
  - 'src/town/{looks,bend,glow,relief,land,sky,space,moods,kit}.ts'
  - 'src/town/{plants,foliage,furniture,signs,water,shuttle}.ts'
  - 'src/town/{hats,clothes,props}.ts'
  - 'src/town/islands/decor.ts'
---

# How the planets look

Old PlayStation art: large pixels, flat facets, few colours with dots between them, simple shapes. Only for changes to how
something looks. `npm run look` checks what a script can.

- Land, plants and furniture have flat facets. Animals and faces are smooth.
- Depth comes from real shapes and flat steps of colour, never from bump maps or soft gradients.
- Colours come from `ink` in `kit.ts`, materials from `looks.ts`. What you see through is dotted, not blended. Only glass is blended: helmets and
  other glass balls are cut into large flat facets (`glassShape`), nearly clear in front and pale at the rim.
- Light has a lantern where it comes from. Lamps are warm and glow, space and shade stay
  dark.
- No paths, and no PlayStation logo or button symbols.
- Compare pictures from before and after: both planets, one close-up, and a phone.
