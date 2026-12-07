# What the animation engine can draw

Every episode is a JSON list of **shots**. Each shot has exactly one narration line, read aloud by one narrator voice (about 2–5 seconds). The shot lasts as long as its line.

## Shot fields
```json
{
  "say": "Max had exactly one day with his robot twin.",
  "set": "park",
  "cam": "mid",
  "time": "day",
  "music": "happy",
  "actors": [
    { "id": "max", "at": [-0.8, 0.4], "face": 40, "pose": "hug", "mood": "happy" },
    { "id": "twin", "at": [0.7, 0.6], "face": -60, "mood": "happy" }
  ]
}
```
- `say`: one sentence or two short ones, **max 22 words**. Narration may quote a character ("Let's see if he's ready," she said). **Words inside double quotes are spoken in that character's own voice**, the rest by the narrator. The speaker is the actor with `"talk": true` in that shot (or set `"speaker": "<actorId>"`). Use real dialogue in about a third of the shots — short, punchy lines in straight double quotes, one speaker per shot.
- `set`: one of the sets below.
- `cam`: `wide` (whole scene), `mid` (characters waist-up group), `high` (from above), `close:<actorId>` (one character), `face:<actorId>` (very close face). The actor must be in that shot.
- `time` (optional, per shot): `day` (default), `evening` (orange sunset), `night` (dark blue sky, moon and stars, lit windows and street lamps). Indoors at night the room lamp is on.
- `weather` (optional): `snow` — snowflakes fall and the ground, roofs and treetops are white. Outdoor sets only (street, park). Keep it the same for every outdoor shot of one episode.
- `music` (optional): background music from this shot on, until another shot changes it: `happy`, `tense`, `sad`, `magic`, `none`. Set it on shot 1.
- `punch` (optional): true — the camera slams in and shakes at the start of the shot. Use only on the big twist or reveal, about once or twice per Short.
- `sfx` (optional): a sound effect at the start of the shot: `pop`, `sparkle`, `boing`, `whoosh`, `thud`, `ding`, `fail`, `tada`, `vanish`.
- `actors`: 1–5 characters. Only characters in the cast.
  - `at`: floor position `[x, z]`. +x is screen right, +z is toward the camera. Keep x within -8..8 and z within -3.5..7.
  - `to`: optional `[x, z]`; the actor walks there during the shot (walking animation is automatic).
  - `face`: degrees. 0 = facing the camera, 90 = facing screen right, -90 = facing screen left. Two characters talking: the left one about 60, the right one about -60.
  - `pose`: `idle`, `walk` (needs `to`), `run` (needs `to`; fast, for chases and panic), `cry`, `sad`, `shock`, `point`, `wave`, `cheer` (jumping with arms up), `hug` (arms forward), `angry` (fists, stomping — villains and tantrums), `laugh`, `eat` (hand to mouth, chewing; pair with `hold` cookie/cake), `sleep` (dozing with "zZz"), `fall` (falls flat on their back — the classic comeuppance), `vanish` (shrinks into sparkles and disappears during the shot — use for midnight).
  - `mood` (face): `normal`, `happy`, `sad`, `shock`, `cry`, `angry`, `sleep`. Poses set a matching mood automatically.
  - `appear`: true — the character or creature assembles out of sparkling blocks at the start of the shot. Use it the moment Bix builds something alive.
  - `sit`: true to sit (only where there is a seat, see sets).
  - `talk`: true to move the mouth (when this character is the one speaking).
  - `label`: a small badge above the head (a number, or text of max 5 characters, e.g. "?", "6h"). `labelTo`: a number the badge counts up to during the shot.

## Sets
- `shop` — Bix's Block Shop. Bix stands behind the counter at `[0, -2.3]` (x between -1 and 1). Customers stand in front of the counter at z 0 to 0.6, x -2.5 to 2.5. **Never place anyone at z -1.9 to -0.5** (that is the counter). Good for: opening, the ask, building, the ending.
- `street` — a town street with houses. Sidewalk z -3 to 0.8, road z 1.5 to 7. Walk along x.
- `park` — grass, trees and a bench. Sit on the bench with `"sit": true` at z -0.25, x -2 to 2. Open grass at z 0 to 4.
- `city` — a busy downtown street: tall glass towers behind, a sidewalk (people stand at z -3 to 0), a road with yellow center lines (z 1.5 to 7.5) and parked cars. Great for chases, big crowds and giant-sized chaos. Same positions as `street`.
- `school` — a classroom with a chalkboard and four student desks facing the camera. Sit at a desk with `"sit": true` at z -0.6 and x -4.5, -1.5, 1.5 or 4.5, `"face": 0`. The teacher stands at x 4 to 6, z -2 (near the teacher's desk) or walks in front at z 1.5 to 3.
- `kitchen` — a kitchen with counter, oven and fridge along the back wall and a table in the middle. Sit at the table with `"sit": true` at `[-2.2, 0.5]` `"face": 90` or `[2.2, 0.5]` `"face": -90`. Free floor x -6 to 6, z 2 to 4. Table top 1.25 high at z 0.5 (props there: `"y": 1.25`, x -1.3 to 1.3).
- `room` — a bedroom. Sit on the bed edge at `[-4.4, -0.4]` with `"face": 90`. Free floor x -3 to 7, z -1 to 3. Use for night and morning scenes.

## Cast
```json
"cast": {
  "bix": { "name": "Bix", "skin": "#f6cfa6", "shirt": "#12b886", "pants": "#1c3d5a", "hair": "#2b1d14", "hairStyle": "short", "hoodie": true },
  "max": { "name": "Max", "skin": "#e8b48a", "shirt": "#fa5252", "pants": "#364fc7", "hair": "#7a4a21", "hairStyle": "short" },
  "twin": { "name": "Block Max", "skin": "#74c0fc", "shirt": "#fa5252", "pants": "#364fc7", "hair": "#1c7ed6", "hairStyle": "short" }
}
```
- Always include **bix exactly as above**. At most 6 cast members.
- People: `skin`, `shirt`, `pants`, `hair` are #rrggbb colors; `hairStyle` is `short`, `long`, `bob`, `spiky`, `bun`, `curly` or `none` (mix them so characters are easy to tell apart); `hoodie` true/false. Use a natural variety of skin tones.
- `voice` (optional, people only): the character's voice. Boys: `Fenrir` (excitable), `Achird` (friendly), `Umbriel` (easygoing). Girls: `Leda` (youthful), `Zephyr` (bright), `Laomedeia` (upbeat), `Aoede` (breezy). Men: `Charon` (deep), `Orus` (firm), `Algenib` (gravelly — good villain dad). Women: `Kore` (firm), `Sulafat` (warm), `Despina` (smooth). Grandpa: `Schedar`. Grandma: `Gacrux`. Bix always has his own voice; give two characters in the same shot different voices.
- `age`: `kid` (smaller; most customers), `teen`, `adult` (taller: parents, teachers, neighbors), `elder` (grey hair unless `hair` is given). Always set `age` for non-kids so heights look right.
- Cats: `"kind": "cat"`, `skin` = fur, `pants` = back patch and tail tip. Birds: `"kind": "bird"`, `skin` = head, `shirt` = body, `pants` = wings; a bird flies (hovers about 2 high) unless `"sit": true` puts it on the ground. Cats and birds can `hold` small items in the mouth or beak.
- Dogs: `"kind": "dog"`, `skin` = fur, `pants` = ears/back patch color, optional `size` 0.5–1.3 (puppy ≈ 0.7). Things Bix builds from blocks look best in bright toy colors (sky blue, pink, lime).
- Do not combine bright yellow skin with a blue shirt or green pants.
- Houses, cars, big machines and other animals (horses, dinosaurs…) cannot be drawn — use a dog, cat or bird, or a blocky `robot` prop. The small objects in **Props** below can.

## Props (objects) — every object the story depends on MUST be visible
Available items: `ball`, `beanie`, `cap`, `crown`, `trophy`, `scarf`, `mittens`, `gift`, `cake`, `cookie`, `book`, `phone`, `robot` (small toy robot), `flower`, `backpack`, `note` (paper/letter/list), `bone`, `bowl`, `coin`, `key`, `star`, `heart`, `box`, `pile` (a heap of mixed stuff: stolen things, presents, junk), `xmastree` (Christmas tree; size about 1.5 makes it taller than a kid), `snowman`, `candycane`, `santahat`, `stocking`, `chair`.
- In an actor: `"hold": "trophy"` (in the hand; a dog holds it in its mouth), optional `"holdColor": "#rrggbb"`. `"wear": "beanie"` (only `beanie`, `cap`, `crown`, `scarf`, `backpack`, `santahat`), optional `"wearColor"`.
- In a shot: `"props": [{ "item": "pile", "at": [2, 1] }]` puts items on the floor. Optional `"y"` height to put it on furniture (shop counter top 1.25 at z -1.2, bed 0.62), `"size"` (default 1.6), `"color"`, `"spin": true` (floats and spins — use for a magical reveal or the key clue), `"appear": true` (pops into existence with sparkles at the start of the shot — use when Bix builds it). Max 6 props per shot. For a heap of one kind of thing (lots of balls, coins, cookies) place 3–6 props of that item close together instead of `pile`; `pile` is only for mixed junk.
- **Rule:** if the narration mentions an object that matters (the thing stolen, the clue, the gift, the twist reveal), that object must appear on screen in that shot via hold, wear or props, and keep the same item and color across shots. If none of the items fits, change the story so it does not depend on an object that cannot be shown.

## Visual pacing
- Change set or camera often; avoid more than 3 shots in a row with the same cam.
- Use `close:`/`face:` for emotional beats, `wide` for new places, `mid` for conversations.
