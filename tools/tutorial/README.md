# The tutorial video

`tutorial/tutorial.mp4` is made by using the real site, one frame at a time, with a pretend student's progress. When the site changes, draw it again instead of editing it.

- `scenes.mjs`: what happens in each part, its captions, and the pretend student's progress and date.
- `stage.html`: the frame around the site: the title, captions, pointer, zoom and progress line.
- `render.mjs`: runs the scenes, draws the frames, joins them, and writes `tutorial/tutorial.mp4`, `tutorial/poster.jpg` and the times in `TUTORIAL_PARTS` in `index.html`.

## Drawing it

Playwright and ffmpeg-static are not dependencies of this repository. Install them in a folder outside it:

    npm install playwright@1 ffmpeg-static
    npx playwright install chromium

Then, from the repository, with `TUTORIAL_MODULES` set to that folder:

    node tools/tutorial/render.mjs --dry            run every scene without drawing, to see that it still works
    node tools/tutorial/render.mjs --only notes     draw just these scenes again, and join
    node tools/tutorial/render.mjs                  draw everything (about five minutes)
    node tools/build-owner.mjs                      the owner copy has the list of parts too

`--only` needs the other scenes from an earlier run, which are kept in `TUTORIAL_WORK`. If a scene gets longer or shorter, the progress line in the others is slightly out until everything is drawn again.

Playwright's Chromium cannot play the video, so the Tutorial tab at the end of the video looks best with installed Chrome or Edge: set `TUTORIAL_CHANNEL` to `chrome` or `msedge`.

## Rules

- Everyone sees the video, so it shows nothing that only the owner copy has.
- The video has no sound. Everything is said in the captions.
- Keep it under 12 MB (`tests/tutorial.test.mjs`): it opens by itself for everyone, phones on mobile data included.
