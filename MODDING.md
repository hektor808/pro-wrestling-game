# Modding Foundation

## Content Pack Layout

Base content lives under `data/`:

```text
data/
  arenas/
  base_manifest.json
  moves/
  presentation/
  rules/
  schema/
  wrestlers/
```

Future mods should use the same collection folders under a content-pack root:

```text
mods/
  pack_id/
	manifest.json
	wrestlers/
	moves/
	rules/
	arenas/
	presentation/
	art/
	audio/
```

## Manifest Format

The base project now includes `data/base_manifest.json`. Future content packs should use the same shape:

- `id`, `displayName`, `version`, `schemaVersion`, `author`, `description`
- `contentType`: `base`, `expansion`, `mod`, or `local_custom`
- `dependencies`
- `loadOrder`
- `files`: arrays of paths for wrestlers, moves, arenas, rules, presentation bindings, pose presets, and impact cues

## ID Rules

- Base IDs use `lower_snake_case`.
- Mod IDs should use `pack_id:item_id`.
- IDs are deterministic references and should be migrated, not renamed casually.

## Load Order

Planned load order:

1. Base game content.
2. Enabled content packs in explicit user order.
3. User custom content.

Mods may add content. Overrides must be explicit and should report conflicts.

## Failure Rules

- Required data errors should fail validation with readable messages.
- Missing optional art/audio should fall back to safe placeholders.
- Bad content should not crash a match once validation has rejected it.

## Current Tooling

Run:

```powershell
npm.cmd run validate:data
npm.cmd run validate:custom
npm.cmd run content:export-sample
npm.cmd run balance:report
```

The current validator checks IDs, stat ranges, move references, finisher/signature references, required fields, default rules, arena geometry, content manifests, presentation bindings, pose presets, impact cues, fallback coverage, and protected-name tripwires.

`tools/validation/content_authoring.mjs` also exposes repository builders and safe wrestler import/export validation. Import validation does not mutate base data. Duplicate IDs are rejected unless a future explicit override workflow is added.

## Local Custom Content

Creator Mode saves custom wrestlers outside base content:

```text
user://content_packs/local_custom/
  manifest.json
  wrestlers/custom_wrestlers.json
```

Node-side tests and tools use an ignored project-local mirror at `content_packs/local_custom/` so validation can run without Godot file APIs. Base files under `data/` must not be edited by custom saves.

Custom wrestler IDs should start with `custom_`. Collisions with base roster IDs are rejected, duplicate custom IDs are rejected unless the same custom wrestler is being edited, and invalid custom wrestlers are skipped during load rather than poisoning the base roster. The originality guard is a small tripwire list, not a legal review; creators still need to keep names, bios, logos, and move names fictional and original.
