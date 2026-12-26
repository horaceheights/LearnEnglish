# Neoglot squirrel professor — soft 3D (2026-12-05)

The user chose this look ("mascot B, soft 3D") on 2026-12-05 from the design
board "Neoglot First Impression". It replaces the semi-realistic set in
`../serious/`, which the app no longer loads and which stays only as history.

The character: a rounded, toy-like squirrel with a large head, big brown eyes
behind round navy glasses, a navy sweater vest over a cream shirt, a black bow
tie and a full curled tail.

| File | Use |
| --- | --- |
| `listening-01.png` … `listening-06.png` | Played once, holding the last frame (hand cupped to the ear). Frame 6 is also the friendly, loading and help picture. |
| `grading-01.png` … `grading-06.png` | Loop: four writing frames, pencil up, green check. |
| `celebrating.png` | Both fists up: lesson passed, a built sentence, a finished dictation. |
| `waving.png` | The welcome screen. It is the third listening pose at full size. |
| `speaking.png` | Holds a microphone: the message before the Speak section (2026-12-25). |
| `building.png` | Holds two blank tiles: the message before the Use section (2026-12-25). |

Frames are 512x512 and the two single pictures 768x768, all transparent PNG,
feet on one spot so a sequence does not jump.

## Making or changing a pose

1. Generate on a flat magenta (#FF00FF) background with no floor and no shadow.
   Gemini 3.1 Flash image followed that instruction; 2.5 Flash lit the backdrop.
2. Pass a frame of this set as the reference picture and describe the same
   proportions, so the character stays the same squirrel. A single picture with
   a reference held the character best; a six-pose sheet drifted once.
3. Put the picture in `source/` and run `python scripts/key_mascot_sheet.py`
   from the repository root. It removes the background, cleans the edge colour
   and rewrites every file here.
4. Copy the changed files to the web app's copies; `mobile/tests/first-impression.test.cjs`
   names them and fails when they differ.

Known difference: the grading frames come from their own sheet and stand a
little taller and slimmer than the listening frames.
