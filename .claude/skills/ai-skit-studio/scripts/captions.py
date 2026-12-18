#!/usr/bin/env python3
"""Build the AI Skit caption file (ASS) from word timestamps of the FINAL cut.

Usage:
  python3 captions.py words.json hooks.json total_seconds out.ass [card_start,card_end]

words.json : [[start, end, "word"], ...]  timestamps of the final edit
hooks.json : [[start, end], ...]  windows where the top CTA text shows
             (the last workflow talking head CTA line, and the final skit CTA line)
             may be []

Render (fonts folder = this skill's assets/fonts):
  ffmpeg -i edit.mp4 -vf "ass=out.ass:fontsdir=ASSETS/fonts" -c:v libx264 -preset veryfast \
         -crf 17 -pix_fmt yuv420p -c:a copy -movflags +faststart final.mp4

Look (Pat's standard, do not change without coach approval):
  one word at a time, no animation, TikTok Sans SemiBold, slightly italic,
  white with a thin black outline, centered just below the middle.
  "comment skit" -> Comment "SKIT".  Top hook: TikTok Sans Bold, not italic.
"""
import json, re, sys

HOOK_TEXT = 'Comment "SKIT"\\Nfor the full guide'

HEADER = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Word,TikTok Sans SemiBold,86,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,1,0,0,100,100,1,0,1,4,2,5,40,40,0,1
Style: Hook,TikTok Sans,74,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,1,0,0,0,100,100,0,0,1,4,2,8,60,60,300,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

# spelling fixes for common mishearings (lower case keys)
FIX = {
    "hicksfield": "Higgsfield", "higgsfield": "Higgsfield", "higgs": "Higgsfield",
    "hicksville": "Higgsfield", "hacksfield": "Higgsfield", "higgsville": "Higgsfield", "hixfield": "Higgsfield",
    "claud": "Claude", "clawd": "Claude", "klawd": "Claude", "cloud": "Claude",
    "guy": "guide",
}
CTA_WORDS = {"skit", "skip", "skid", "skitch", "skits", "sket"}


def ts(t):
    h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def clean(w):
    w = w.strip().lstrip("-")
    w = re.sub(r"[.,;:]+$", "", w)
    return w


def prep(words):
    out = []
    for s, e, w in sorted(words):
        c = clean(w)
        if not c:
            continue
        key = c.lower().strip("?!")
        if key in FIX:
            c = FIX[key] + ("?" if c.endswith("?") else "")
        # Comment "SKIT"
        if key in CTA_WORDS and out and out[-1][2].lower() == "comment":
            c = '"SKIT"'
        out.append([s, e, c])
    # merge "higgsfield ai slash mcp" style sequences into one word
    merged, i = [], 0
    while i < len(out):
        w = out[i][2].lower()
        URLW = ("ai", "a.i", "dot", ".ai", "that", "slash", "/", "mcp", "m.c.p")
        if w.startswith("higgsfield") and i + 1 < len(out) and out[i + 1][2].lower() in URLW:
            j = i + 1
            while j < len(out) and out[j][2].lower() in URLW and out[j][0] - out[i][0] < 3:
                j += 1
            if out[j - 1][2].lower() == "mcp":
                merged.append([out[i][0], out[j - 1][1], "higgsfield.ai/mcp"])
                i = j
                continue
        merged.append(out[i])
        i += 1
    return merged


def build(words, hooks, total, path, card=None):
    words = prep(words)
    if card:
        words = [w for w in words if not (card[0] <= w[0] < card[1])]
    lines = [HEADER]
    for i, (s, e, w) in enumerate(words):
        nxt = words[i + 1][0] if i + 1 < len(words) else total
        end = min(nxt, max(e, s + 0.25) + 0.35, s + 1.0)
        end = max(end, s + 0.15)
        if i + 1 < len(words):
            end = min(end, nxt)
        if card and s < card[0]:
            end = min(end, card[0])
        lines.append(f"Dialogue: 1,{ts(s)},{ts(end)},Word,,0,0,0,,{{\\pos(540,1080)}}{w}\n")
    for s, e in hooks:
        lines.append(f"Dialogue: 0,{ts(s)},{ts(e)},Hook,,0,0,0,,{HOOK_TEXT}\n")
    open(path, "w").write("".join(lines))
    return words


if __name__ == "__main__":
    words = json.load(open(sys.argv[1]))
    hooks = json.load(open(sys.argv[2]))
    total = float(sys.argv[3])
    card = [float(x) for x in sys.argv[5].split(",")] if len(sys.argv) > 5 else None
    ws = build(words, hooks, total, sys.argv[4], card)
    print(" ".join(f"{s:.1f}:{w}" for s, e, w in ws))
