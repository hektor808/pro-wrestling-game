extends CanvasLayer
class_name MatchSetupController

const RosterSelectAdapterScript := preload("res://src/Presentation/Menu/RosterSelectAdapter.gd")
const MenuNavigationControllerScript := preload("res://src/Presentation/Menu/MenuNavigationController.gd")

var label: Label = null
var nav = MenuNavigationControllerScript.new()
var roster: Array[Dictionary] = []
var moves: Array[Dictionary] = []
var arenas: Array[Dictionary] = []
var rulesets: Array[Dictionary] = []
var content_summary: Dictionary = {}
var setup: Dictionary = {}
var screen: String = "main"
var main_fields: Array = ["exhibition", "cpu_sim", "creator", "content_tools", "options", "quit"]
var exhibition_fields: Array = ["mode", "player", "opponent", "arena", "rules", "seed", "start", "back"]
var content_tools_fields: Array = ["creator", "back"]


func _ready() -> void:
	var panel: ColorRect = ColorRect.new()
	panel.color = Color(0.91, 0.94, 0.96, 0.96)
	panel.position = Vector2(96.0, 76.0)
	panel.size = Vector2(760.0, 520.0)
	add_child(panel)
	label = Label.new()
	label.position = Vector2(124.0, 100.0)
	label.size = Vector2(704.0, 468.0)
	label.add_theme_color_override("font_color", Color("#101820"))
	label.add_theme_font_size_override("font_size", 15)
	add_child(label)
	visible = false


func configure(content_database, default_player_id: String, default_opponent_id: String, default_seed: int, default_mode: String, default_arena_id: String = "foundry_hall", default_ruleset_id: String = "standard_singles") -> void:
	roster = RosterSelectAdapterScript.options(content_database.list_wrestlers())
	moves = content_database.list_moves()
	arenas = content_database.list_arenas()
	rulesets = content_database.list_rulesets()
	content_summary = content_database.content_tools_summary()
	setup = {
		"mode": default_mode,
		"playerId": default_player_id,
		"opponentId": default_opponent_id,
		"arenaId": default_arena_id,
		"rulesetId": default_ruleset_id,
		"seed": default_seed,
		"fields": exhibition_fields
	}
	screen = "main"
	nav.configure(main_fields, 0)
	_refresh()


func handle_menu(menu_command: Dictionary) -> Dictionary:
	var nav_result: Dictionary = nav.apply(menu_command)
	var field: String = str(nav_result.get("field", ""))
	var horizontal: int = int(nav_result.get("horizontal", 0))
	if screen == "exhibition" and horizontal != 0:
		_apply_horizontal(field, horizontal)
	if bool(nav_result.get("confirm", false)):
		var confirmed: Dictionary = _handle_confirm(field)
		if str(confirmed.get("action", "none")) != "none":
			return confirmed
	if bool(nav_result.get("cancel", false)):
		if screen == "main":
			return { "action": "cancel", "setup": setup.duplicate(true) }
		_set_screen("main")
	_refresh()
	return { "action": "none", "setup": setup.duplicate(true) }


func selected_setup() -> Dictionary:
	return setup.duplicate(true)


func _apply_horizontal(field: String, horizontal: int) -> void:
	if field == "mode":
		_swap_mode()
	elif field == "player":
		setup["playerId"] = RosterSelectAdapterScript.cycle(roster, str(setup.get("playerId", "")), str(setup.get("opponentId", "")), horizontal)
	elif field == "opponent":
		setup["opponentId"] = RosterSelectAdapterScript.cycle(roster, str(setup.get("opponentId", "")), str(setup.get("playerId", "")), horizontal)
	elif field == "arena":
		setup["arenaId"] = _cycle_id(arenas, str(setup.get("arenaId", "")), horizontal)
	elif field == "rules":
		setup["rulesetId"] = _cycle_id(rulesets, str(setup.get("rulesetId", "")), horizontal)
	elif field == "seed":
		setup["seed"] = maxi(1, int(setup.get("seed", 12345)) + horizontal)


func _swap_mode() -> void:
	setup["mode"] = "cpu_vs_cpu_debug" if str(setup.get("mode", "player_vs_cpu")) == "player_vs_cpu" else "player_vs_cpu"


func _handle_confirm(field: String) -> Dictionary:
	if screen == "main":
		match field:
			"exhibition":
				setup["mode"] = "player_vs_cpu"
				_set_screen("exhibition")
			"cpu_sim":
				setup["mode"] = "cpu_vs_cpu_debug"
				_set_screen("exhibition")
			"creator":
				return { "action": "creator", "setup": setup.duplicate(true) }
			"content_tools":
				_set_screen("content_tools")
			"options":
				content_summary["lastPlaceholder"] = "Options menu is planned for Phase I."
			"quit":
				content_summary["lastPlaceholder"] = "Quit is disabled in the editor-safe slice."
		return { "action": "none", "setup": setup.duplicate(true) }
	if screen == "content_tools":
		if field == "creator":
			return { "action": "creator", "setup": setup.duplicate(true) }
		_set_screen("main")
		return { "action": "none", "setup": setup.duplicate(true) }
	match field:
		"start":
			return { "action": "start", "setup": setup.duplicate(true) }
		"back":
			_set_screen("main")
		"mode":
			_swap_mode()
		"seed":
			setup["seed"] = int(setup.get("seed", 12345)) + 1
	return { "action": "none", "setup": setup.duplicate(true) }


func _set_screen(next_screen: String) -> void:
	screen = next_screen
	match screen:
		"main":
			nav.configure(main_fields, 0)
		"content_tools":
			nav.configure(content_tools_fields, 0)
		_:
			nav.configure(exhibition_fields, 1)
	_refresh()


func _refresh() -> void:
	if label == null:
		return
	if screen == "main":
		_refresh_main()
		return
	if screen == "content_tools":
		_refresh_content_tools()
		return
	var fields: Array = exhibition_fields
	var cursor: String = fields[nav.cursor_index] if not fields.is_empty() else ""
	var lines: Array[String] = [
		"Ringcraft Legends",
		"Exhibition",
		"",
		"%s Mode: %s" % [_mark(cursor, "mode"), setup.get("mode", "")],
		"%s Player: %s" % [_mark(cursor, "player"), RosterSelectAdapterScript.summary_for(roster, str(setup.get("playerId", "")))],
		"%s Opponent: %s" % [_mark(cursor, "opponent"), RosterSelectAdapterScript.summary_for(roster, str(setup.get("opponentId", "")))],
		"%s Arena: %s" % [_mark(cursor, "arena"), _summary_for(arenas, str(setup.get("arenaId", "")))],
		"%s Rules: %s" % [_mark(cursor, "rules"), _rules_summary_for(str(setup.get("rulesetId", "")))],
		"%s Seed: %s" % [_mark(cursor, "seed"), setup.get("seed", 12345)],
		"%s Start Match" % _mark(cursor, "start"),
		"%s Back" % _mark(cursor, "back"),
		"",
		"Player",
	]
	lines.append_array(RosterSelectAdapterScript.detail_for(roster, str(setup.get("playerId", "")), moves))
	lines.append("")
	lines.append("Opponent")
	lines.append_array(RosterSelectAdapterScript.detail_for(roster, str(setup.get("opponentId", "")), moves))
	lines.append("")
	lines.append("W/S or arrows: Select   A/D: Change   Enter/K: Confirm   Esc: Back")
	label.text = "\n".join(lines)


func _refresh_main() -> void:
	var cursor: String = main_fields[nav.cursor_index] if not main_fields.is_empty() else ""
	var placeholder: String = str(content_summary.get("lastPlaceholder", ""))
	var lines: Array[String] = [
		"Ringcraft Legends",
		"Main Menu",
		"",
		"%s Exhibition" % _mark(cursor, "exhibition"),
		"%s CPU Simulation" % _mark(cursor, "cpu_sim"),
		"%s Creator Mode" % _mark(cursor, "creator"),
		"%s Content Tools" % _mark(cursor, "content_tools"),
		"%s Options (future)" % _mark(cursor, "options"),
		"%s Quit (future)" % _mark(cursor, "quit"),
		"",
		"Loaded packs: %s | Wrestlers %s | Moves %s | Arenas %s | Rules %s" % [
			content_summary.get("contentPacks", 0),
			content_summary.get("wrestlers", roster.size()),
			content_summary.get("moves", moves.size()),
			content_summary.get("arenas", arenas.size()),
			content_summary.get("rulesets", rulesets.size())
		],
		placeholder,
		"",
		"W/S or arrows: Select   Enter/K: Confirm   Esc: Return to match"
	]
	label.text = "\n".join(lines)


func _refresh_content_tools() -> void:
	var valid: bool = bool(content_summary.get("valid", true))
	var errors: Array = content_summary.get("errors", [])
	var warnings: Array = content_summary.get("warnings", [])
	var lines: Array[String] = [
		"Ringcraft Legends",
		"Content Tools",
		"",
		"Status: %s" % ("valid" if valid else "needs attention"),
		"Content packs: %s" % content_summary.get("contentPacks", 0),
		"Wrestlers: %s" % content_summary.get("wrestlers", 0),
		"Moves: %s" % content_summary.get("moves", 0),
		"Arenas: %s" % content_summary.get("arenas", 0),
		"Rulesets: %s" % content_summary.get("rulesets", 0),
		"Presentation bindings: %s" % content_summary.get("presentationBindings", 0),
		"Pose presets: %s" % content_summary.get("posePresets", 0),
		"Impact cues: %s" % content_summary.get("impactCues", 0),
		"",
		"%s Open Creator Mode" % _mark("creator" if nav.cursor_index == 0 else "", "creator"),
		"Creator saves valid local custom wrestlers outside base content.",
		"Use npm run validate:data, validate:custom, and balance:report for authoring checks.",
		"",
		"Errors: %s" % errors.size(),
		"Warnings: %s" % warnings.size(),
		"%s Back" % _mark("back" if nav.cursor_index == 1 else "", "back")
	]
	label.text = "\n".join(lines)


func _cycle_id(items: Array[Dictionary], current_id: String, direction: int) -> String:
	if items.is_empty():
		return current_id
	var ids: Array[String] = []
	for item: Dictionary in items:
		ids.append(str(item.get("id", "")))
	var index: int = maxi(0, ids.find(current_id))
	var delta: int = 1 if direction >= 0 else -1
	index = (index + delta + ids.size()) % ids.size()
	return ids[index]


func _summary_for(items: Array[Dictionary], item_id: String) -> String:
	for item: Dictionary in items:
		if str(item.get("id", "")) == item_id:
			return str(item.get("displayName", item.get("name", item_id)))
	return item_id


func _rules_summary_for(ruleset_id: String) -> String:
	for ruleset: Dictionary in rulesets:
		if str(ruleset.get("id", "")) == ruleset_id:
			return "%s | pin %s sub %s rope %s time %s" % [
				ruleset.get("displayName", ruleset_id),
				"on" if bool(ruleset.get("winByPinfall", true)) else "off",
				"on" if bool(ruleset.get("winBySubmission", true)) else "off",
				"on" if bool(ruleset.get("ropeBreaks", true)) else "off",
				ruleset.get("timeLimitSeconds", 0)
			]
	return ruleset_id


static func _mark(cursor: String, field: String) -> String:
	return ">" if cursor == field else " "
