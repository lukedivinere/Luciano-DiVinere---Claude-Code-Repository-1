# Production guide (pictures, clips, checking)

Everything here was learned making the reference video. Follow it exactly. Settings and model names stay in your tool calls; never show them to the creator.

## Models and settings
- Pictures: `generate_image` / `generate_image_batch` with `nano_banana_pro` (use `medias` with role `image` for references). Use edits of approved pictures, not fresh generations, whenever a picture should match an earlier one.
- Clips: `generate_video_batch` with `seedance_2_5`, `resolution: 480p`, `aspect_ratio: 9:16`, `generate_audio: true`, duration 4 to 10 seconds, the approved start picture in `medias` with role `start_image`, plus 1 or 2 character pictures with role `image_reference`. About 3 credits per second.
- Sharp version: `upscale_video`, provider `bytedance`, `resolution: 2k`, `preset: aigc`, `fps: 24`, `width: 480`, `height: 854`, `video_id` = the clip job id. Output 1440x2562. About 1 credit per second.
- Uploads: `media_upload` gives a presigned URL; PUT the bytes with curl, then `media_confirm`. Style anchors in `assets/style/` upload the same way.
- Waiting: `jobs_wait` (max 12 jobs per call), then one `show_generation_by_ids` for the whole batch.
- Max 12 jobs per batch call.

## Style lines (put first in every prompt)
Upload 2 anchors of the chosen style once and pass them as style references for character and set pictures. Never pass a style anchor into a video generation (people in it leak in); videos get the approved start picture instead.

**Neon Graphic** (anchors `neon_*.jpg`):
"Glossy illustrated cartoon style, like a high end animated music video: clean bold outlines, soft painted shading, smooth glowing skin, big expressive eyes and faces, warm golden sunset light with pink and orange sky, neon pink and teal city glow, string lights, palm trees, rich saturated colors, vertical 9:16. NOT photoreal, NOT a Pixar style 3D render."

**Soft 3D** (anchors `soft_*.jpg`):
"Soft stylized 3D animation, smooth rounded shapes, matte soft skin with subtle subsurface glow, hazy pastel light, gentle depth of field, clean bright colors, slightly oversized expressive eyes, cozy cinematic lighting, vertical 9:16. NOT photoreal, NOT flat 2D."

## Characters
1. Photos in (3 to 6). Write the feature list and get a yes: hair (length, texture, how the top sits, fade or not), face shape, jaw, nose, eyes and brows, facial hair, skin tone (say it exactly, e.g. "fair light olive skin"), build.
2. Make a half body front view in the style, white or simple background, using the photos plus one style anchor. Fix one or two features per round.
3. Save the approved picture (keep its media id). Optionally save as an Element with `elements_create` (category character) and reference it in prompts as `<<<element_id>>>`.
4. Glow up = EDIT of the approved picture, changing only the outfit and accessories (sunglasses, chain, linen shirt). Never a fresh drawing, or the face changes.
5. Side characters: original, each with one strong look (hair color, outfit color, prop) so they never blend. Give each a front view.

## Style lock (most important lesson)
Pictures drawn fresh from text drift toward a generic 3D cartoon look (bigger eyes, rounder faces). To keep the style:
- Build every shot picture as an EDIT of an approved picture (the character picture or an earlier approved shot), changing pose, place and framing.
- For two shots in the same spot, use the LAST frame of the earlier approved clip as the start picture of the next one (extract it with ffmpeg, upload it). This gives perfect continuity.
- Keep a small locked reference pack per video: the creator, the creator glow up, each side character, each place. Use only these as references.

## Storyboard
- One start picture per shot, 9:16, framed like the final shot (close up, medium or wide). Show them in one grid with shot numbers.
- Camera height: eye level unless the story needs otherwise. A "from her point of view" shot is at her eye height, looking straight at the subject.
- Never put boat railings, deck edges or furniture edges at the bottom of the frame; they jitter in video.
- No readable text anywhere in a shot picture: blank papers, blank laptop lids, blurry or wordless shop signs. Say "no text, no logos" in every picture prompt.
- Mostly close ups and medium shots; wide shots only to show the place or the glow up.
- Fix only the bad pictures, by editing them.

## Motion (Pat's "method A")
Prompts that ask for "subtle movement" or "static camera" make clips that look like still pictures. Always:
- Describe real continuous action: people walk, turn, dance, toast, shove, laugh, gesture with their hands.
- Add a real camera move: slow push in, orbit, tracking, glide, handheld follow.
- Add life: wind in hair and clothes, water moving, lights flickering, background people moving.
- One shot per clip. Size the clip to the action and the line (4 to 8 seconds).
- For a reaction: say exactly what the eyes do and when ("glares to the left the whole time, then at 2s turns her head right, notices something, eyes widen"). Do not let characters look left and right over and over.

## Dialogue in prompts
- Prompt order: style line, then "Natural lip sync, clear pronunciation, American English. Audio: dialogue and [named sound effects] only, no narrator, no voiceover, absolutely no background music. No subtitles, no on screen text, no logos." Then setting, who is where (left or right, nobody switches sides), action with timings, and the exact line with who says it and when.
- Only the speaker's mouth moves. Say "the others do not speak".
- Name the accent every time: "casual American accent".
- Spell for sound: "Higz field" for Higgsfield, "Klawd" for Claude, "comment skit" as one word. Subtitles keep real spelling.
- Keep about half a second after the last word.

## Filters (things that get blocked)
- Bikinis, bare shoulders in close ups and over the shoulder shots, and kisses on the lips get blocked. Use summer dresses, a kiss on the cheek, a hug.
- Wedge shaped supercars in some styles trip the copyright filter. Describe an original car: "lime green convertible with round headlights".
- Brand names in prompts fail. Describe instead.
- If a clip is blocked, change the wording and the outfit, not the story. Tell the creator in one line.

## Checking (every clip, before the creator sees it)
1. Transcript: run faster_whisper ("small", int8, language en, word timestamps, `vad_filter=True`) in `sandbox_exec` and compare to the script word for word. Flag missing, extra or wrong words and lines that should be silent. Without the VAD filter, silent clips come back as fake lines like "Thanks for watching"; a segment with no_speech_prob above 0.5 is not real speech.
2. Frames: make a grid (`ffmpeg -vf "fps=2,scale=110:-1,tile=8x2"`) and look at it. Flag: wrong face, wrong outfit, style drift, extra or missing people, props that teleport, text or logos, sideways or collage frames, hidden hard cuts inside the clip.
3. Motion: mean absolute frame difference on small grayscale frames. Under about 1.5 means it looks like a still picture; aim for 2 or more.
4. Sound: no music, no beat. Dialogue clear.
5. Report each problem as "fix in the edit, free" (trim, mute, cut a word) or "redo, about N credits". Never redo without a yes.

## Delivery naming
`01 Hook.mp4`, `02 Bet.mp4` ... in story order. Letters, numbers, spaces, dots, dashes and underscores only.
