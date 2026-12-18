# Cinematic look (the creator's film formula: apply to every skit)

Recovered from the creator's FILM_FORMULA.md (the approved Jet and Proposal skits). The creator wants every skit to look smooth and like an actual film. Apply this to every picture prompt, every clip prompt and every edit. It does not override the brief's pay rules.

## Pictures (keyframes)
- **Framing:** close ups and extreme close ups by default, with faces filling 60 to 80% of the frame width. Wides only when the viewer needs to know where we are, and even then keep the people large. About 60% close ups, 20% inserts (hands, keys, money, phone), 20% wides.
- **Composition:** keep the subject centered.
- **Power:** use a low angle on whoever holds power (the doubter in part 1, the creator in part 2).
- **Lighting:** a warm key light with a cool rim light, big catchlights in the eyes, shallow depth of field with large soft bokeh, and rich saturated color.
- **Emotion:** each shot shows ONE clear emotion that reads with the sound off, described in detail ("eyes glassy and watery, lower lip trembling", "jaw drops, eyes wide").
- **Consistency:** the same faces, hair and outfits in every shot. A character's outfit only changes for the deliberate glow up. The doubter keeps one outfit for the whole skit.
- **Locked references:** build every keyframe from the locked character pictures and a location picture. Never draw from text alone.
- **Prompt pattern:** `[shot type + angle], [character + exact wardrobe], [one action], [one emotion with specific face details], [setting + time of day + lighting], subject centered, stylized 3D animated feature film look, warm key light with cool rim light, big catchlights, shallow depth of field with large bokeh, vertical 9:16, no text, no logos.`
- **Contact sheet:** before showing the storyboard, put all keyframes in one sheet and redo any whose face style, palette or framing does not match.

## Clips
- **Camera:** locked, or a slow push in. A slow glide or orbit only for reveals. No drifting moves that push people out of frame.
- **Acting:** small, readable facial acting: eye darts, blinks, a quivering chin, slow smiles. Avoid big body flailing.
- **Always say:** "the characters stay in frame, no morphing, smooth cinematic motion, film look".
- **Voices:** speaking shots get their voice from the clip itself, built in by the model. With an `audio_references` sample: `says ... in exactly the same voice as the man in @Audio1 (voice only, not his words): "<line>"`. Plus: `Natural lip sync, clear pronunciation, American English. Audio: dialogue and <ambience> only, absolutely no background music. No subtitles, no text on screen.`
- **Silent shots:** generate_audio off (silent shots often get blocked by the audio filter), then add sound effects in the edit.

## Edit
- **Pacing:** hard cuts that land on the first and last spoken word. Shots average about 1.5 to 2 s. Hold longer only on the emotional peak: a silent despair or crying close up of about 2 s, or the key insult line.
- **The only special transitions** are the desk dissolve into the real footage and the black time card.
- **Sound:** an Epidemic sound effect on every action and reveal (keys, door, engine, tow chains, footsteps), plus a quiet ambience bed (street or restaurant at about 0.11 to 0.14). No music.
- **Mix:** keep each clip's own audio untouched apart from a flat gain and 10 to 15 ms edge fades. amix normalize=0, then loudnorm I=-14, TP=-1.5.
- **Check before delivery:** a transcript check, loudness check, caption-presence check and a scan for frame jumps.
