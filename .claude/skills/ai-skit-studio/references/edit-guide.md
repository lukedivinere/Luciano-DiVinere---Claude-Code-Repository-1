# Edit guide (Route B: you edit the full video)

Goal: one finished 1080x1920 vertical video, about 80 seconds (85 max), fast and punchy, in this order:

1. Story part 1 (AI clips): hook, "Bet.", grind, ending on the character at their desk
2. Cross dissolve (about 0.8s) from the AI desk shot into the creator's real desk timelapse
3. Desk timelapse (about 2 to 3s, sped up)
4. Talking head intro
5. Screen steps
6. Talking head outro, ending with "Now, let's get back to the story." (the CTA text shows on screen for this whole shot)
7. HARD CUT to the black time card (about 1 to 1.5s)
8. HARD CUT to story part 2 (AI clips): glow up, reaction, payoff, "How did you...?", CTA

No other transitions unless the creator has coach approval. No music.

## 0. Footage check (before any editing)
Transcribe every uploaded file (faster_whisper "small", word timestamps) and look at a frame grid of each. Then tell the creator, in a short checklist, what you found and what is missing:
- ✅ / ❌ Desk timelapse (a real desk, no talking needed)
- ✅ / ❌ Talking head intro (first workflow line)
- ✅ / ❌ Screen steps: list each step of the script and whether you see and hear it (screenshot, higgsfield.ai/mcp, connect, continue, connected to Claude, attach screenshot, paste prompt, the result, posting)
- ✅ / ❌ Talking head outro ending with "now let's get back to the story"
- Vertical 9:16? Sound clear? Face lit?
They may add extra footage. Ask for missing pieces before editing. If they want to go without one, use the approval rule.

## 1. Pacing (shares, not a timer)
| Part | Share | At 80s |
|---|---|---|
| Story part 1 | 25 to 30% | 20 to 24s |
| Dissolve + timelapse | 3 to 5% | 2 to 4s |
| Workflow | 35 to 40% | 28 to 32s |
| Time card | about 2% | 1 to 1.5s |
| Story part 2 | 25 to 30% | 20 to 24s |
If one part runs long, trim the others so the total lands near 80s. Every story beat must still read. Screen steps cut every 1 to 3 seconds.

## 2. Takes and pauses (mandatory)
- **Last take wins.** When the same line is said more than once in a file, keep only the LAST full take of that line. Find repeats by comparing the transcript text (same or nearly the same words). Drop earlier takes, false starts and "wait, let me redo that".
- **Cut every pause.** Inside talking heads and screen voiceover, remove gaps between lines and between sentences. Keep about 0.08s before a line and 0.15s after. No breaths, no "um", no dead air. It must feel quick and crisp.
- Never cut inside a word. Cut points come from word timestamps.
- Screen recordings: speed up the boring parts (loading, typing) so the screen keeps up with the voice. Hold the key moments (the connect button, the result) long enough to read.

## 3. Build commands
Work at 1080x1920, 30 fps for real footage (or 24 to match the AI clips; pick one and convert everything to it), AAC 48k stereo.

Normalize each piece:
```
ffmpeg -y -ss START -to END -i in.mp4 -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1" \
  -af "aresample=48000,aformat=channel_layouts=stereo" -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p -c:a aac -b:a 192k pieceNN.mp4
```
AI clips are 1440x2562 after the sharp step; the same scale and crop brings them to 1080x1920.

Desk timelapse (speed it to about 2 to 3 seconds):
```
ffmpeg -y -i desk.mp4 -vf "setpts=PTS/SPEED,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30" -an -t 3 desk_fast.mp4
```
Add silent audio to any piece with no sound (`-f lavfi -i anullsrc=r=48000:cl=stereo -shortest`) before joining.

Cross dissolve from the last AI story part 1 clip into the desk timelapse (0.8s):
```
ffmpeg -y -i ai_desk.mp4 -i desk_fast.mp4 -filter_complex \
 "[0:v][1:v]xfade=transition=fade:duration=0.8:offset=OFFSET[v];[0:a][1:a]acrossfade=d=0.8[a]" \
 -map "[v]" -map "[a]" -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac bridge.mp4
```
OFFSET = length of ai_desk.mp4 minus 0.8.

Time card (text from the story, all caps):
```
ffmpeg -y -f lavfi -i color=c=black:s=1080x1920:d=1.3:r=30 -f lavfi -i anullsrc=r=48000:cl=stereo -t 1.3 \
 -vf "drawtext=fontfile=ASSETS/fonts/TikTokSans-SemiBold.ttf:text='2 YEARS LATER':fontsize=80:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2:enable='gte(t,0.1)'" \
 -c:v libx264 -pix_fmt yuv420p -c:a aac card.mp4
```
White, no outline, no italic, dead center. The text appears 0.1s after the cut to black. Hard cut in, hard cut out.

Join everything with the concat demuxer (all pieces must share size, fps and audio format), then loudness:
```
ffmpeg -y -f concat -safe 0 -i list.txt -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:a aac -b:a 192k -movflags +faststart edit.mp4
```

## 4. Captions (on the final cut only)
1. Transcribe `edit.mp4` with word timestamps. Save `[[start,end,word],...]` as words.json.
2. Fix spelling to the script (Higgsfield, Claude, higgsfield.ai/mcp). Drop words the model invented. Add missed words by hand from the script.
3. hooks.json = two windows: the whole last talking head shot of the workflow (from its first frame to the cut to the time card), and the final skit CTA line to the end. Nowhere else. Never through the whole workflow.
4. No captions on the time card. Remove any word that falls inside the card, and end the last word before the card exactly at the cut.
5. Run `python3 scripts/captions.py words.json hooks.json TOTAL subs.ass CARD_START,CARD_END` (the card window keeps captions off the card), then render:
```
ffmpeg -y -i edit.mp4 -vf "ass=subs.ass:fontsdir=ASSETS/fonts" -c:v libx264 -preset veryfast -crf 17 -pix_fmt yuv420p -c:a copy -movflags +faststart final.mp4
```
Caption look (standard): one word at a time, no animation, TikTok Sans SemiBold slightly italic, white with a thin black outline (outline 4, shadow 2 at 1080 wide), centered just below the middle. "SKIT" is written "SKIT" in caps with quotes. Top hook: TikTok Sans Bold, not italic, two lines: Comment "SKIT" / for the full guide.

## 5. Check before sending
- Watch a frame grid every 2 seconds: right order, dissolve looks smooth, card is clean, captions never cover faces, hook only in the two windows.
- Transcribe the final: every line present once, last takes only, no repeated words at cut points.
- Length 80s (85 max). Video and audio streams end within 0.3s of each other (`ffprobe` both).
- Loudness about -14 LUFS, dialogue clear, no music.
- Send `final.mp4` (captions) and `edit.mp4` (clean), named like `AI Skit final.mp4` and `AI Skit clean.mp4`.
