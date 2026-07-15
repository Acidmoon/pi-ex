---
name: web-video-workflow
description: End-to-end workflow for turning a source document into a polished narrated 16:9 web video presentation. Use when Codex needs to combine web-video-presentation with web-design-engineer and frontend-design, create each video in an isolated folder, polish copy with MiniMax M2.7, use source-backed media, limit subagents to three, generate optional TTS audio, and perform a final visual readability audit before delivery.
---

# Web Video Workflow

Use this skill as the orchestrator for source-to-video projects. It wraps:

- `$web-video-presentation` for script, outline, scaffold, chapters, audio, recording flow.
- `$web-design-engineer` together with `$frontend-design` for every visual/frontend build or refinement pass.

Always read those skills when entering their phases. This skill adds the project hygiene, asset policy, copy polish, subagent limit, and final audit rules learned from real production use.

## Non-Negotiables

- Each video project must live in its own dedicated folder. Create that folder before any writing, scaffolding, downloads, or generation. Do not scatter files in the workspace root.
- Preserve the original input as `source/` material. `source` means the documents, URLs, notes, images, or references provided by the user.
- Keep subagents to at most 3 total active workers for the job.
- Use `$web-design-engineer` and `$frontend-design` together whenever implementing or improving the web presentation.
- Polish visible page copy and narration with MiniMax M2.7 when `mmx` is available and authenticated.
- Image/source priority is fixed: search for official real images first, then use code-based demonstrations, and only then use mmx/image2 generated images.
- Final audit before delivery is mandatory. Focus on spacing, font sizes, readability, animation clarity, and whether every visual is visible at 16:9.

## Folder Layout

Create one folder named from the topic, for example:

```text
<topic-video>/
+-- source/
|   +-- original.*          # exact user input or copied source file
|   +-- sources.md          # URLs / provenance notes for downloaded media
+-- article.md
+-- script.md
+-- outline.md
+-- presentation/
    +-- public/assets/
    +-- public/audio/
    +-- src/chapters/
```

If the user provides a file path, copy or preserve its contents into `source/` and also create `article.md` for the workflow. Keep downloaded images under `presentation/public/assets/<provider-or-source>/`.

## Workflow

1. **Source intake**
   - Create one dedicated folder for this video project first; all files for that video must stay inside it.
   - Store user-provided material under `source/`.
   - Record web/media provenance in `source/sources.md`.

2. **Content planning**
   - Use `$web-video-presentation` Phase 1.
   - Produce `article.md`, `script.md`, and `outline.md`.
   - If MiniMax is available, polish `script.md` with:
     `mmx text chat --model MiniMax-M2.7`
   - Preserve `---` step separators exactly when polishing.
   - Manually verify facts after model polish; never trust rewritten numbers blindly.

3. **Checkpoint plan**
   - Stop for user confirmation of script, outline, theme, media plan, and development mode.
   - Default development mode is chapter-by-chapter confirmation.
   - If subagents are used after chapter 1, cap active subagents at 3.

4. **Scaffold and frontend build**
   - Use `$web-video-presentation` scaffold for the Vite/React presentation.
   - For every chapter implementation, apply `$web-design-engineer` and `$frontend-design`.
   - Follow this image priority strictly:
     1. Search for and download official real images from authoritative sources, such as NASA, ESA, product docs, official press kits, museums, universities, or the user-provided source.
     2. If no appropriate official real image exists, use code-based demonstrations with SVG/CSS/Canvas/HTML as explanatory visuals.
     3. Use mmx/image2 generated images only as the final fallback, or when the user explicitly asks for generated imagery.
   - Record every downloaded image source in `source/sources.md`.
   - Generated art must be labeled in `source/sources.md` as generated, including the tool/model used when known.

5. **Per-chapter rules**
   - Each chapter has its own folder, CSS prefix, and `narrations.ts`.
   - Keep `narrations.length` equal to the number of visual steps.
   - Bump `src/hooks/useStepper.ts` `STORAGE_KEY` after adding/removing/reordering chapters or changing step counts.
   - Run `npx tsc --noEmit` after each chapter or meaningful batch.

6. **Audio**
   - Run `npm run extract-narrations`.
   - Use MiniMax TTS only after checking `mmx quota` has `speech_generation` or `speech-hd` quota.
   - Good Chinese voices to consider:
     - `Chinese (Mandarin)_Warm_Girl`
     - `Chinese (Mandarin)_Sweet_Lady`
     - `female-tianmei-jingpin`
   - If project bash TTS script fails for missing `jq`, use PowerShell or another deterministic loop over `audio-segments.json` to call `mmx speech synthesize`.

7. **Final audit**
   - Run `scripts/audit_presentation.py <presentation-dir>`.
   - Also inspect the page manually in browser.
   - Fix all text under 14px unless it is hidden/metadata; prefer 16px+.
   - Check spacing and rhythm: no cramped panels, no overlapping text, no tiny captions needed for comprehension.
   - Check animation: clear, not distracting, not too fast, and not the main substitute for official real images when those exist.
   - Verify images render, are not broken, and have provenance in `source/sources.md`.
   - Run `npx tsc --noEmit` and `npm run extract-narrations`.

## MiniMax Copy Polish Prompt

Use this shape when polishing narration or page copy:

```text
You are a Chinese web-video copy editor. Polish the text so it sounds natural, visual, and suitable for a narrated science/explainer video. Do not change facts, numbers, names, or ordering. Preserve all --- separators exactly. Avoid AI-sounding phrases, fake empathy, exaggerated claims, and generic slogans. Output only the revised text.
```

For visible UI/page copy, request strict JSON keyed by existing IDs, then manually patch the code.

## Recording Handoff

For the user:

- Open `http://127.0.0.1:<port>/?auto=1`.
- Use full-screen browser or OBS window capture.
- Press Space once to unlock autoplay.
- Disable cursor capture in OBS if needed.
- Stop dev server after recording.

## References

- Final audit script: `scripts/audit_presentation.py`
