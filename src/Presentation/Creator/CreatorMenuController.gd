extends CanvasLayer
class_name CreatorMenuController

const MenuNavigationControllerScript := preload("res://src/Presentation/Menu/MenuNavigationController.gd")
const CreatorModeControllerScript := preload("res://src/Creator/CreatorModeController.gd")
const WrestlerEditorScreenScript := preload("res://src/Presentation/Creator/WrestlerEditorScreen.gd")
const StatsEditorPanelScript := preload("res://src/Presentation/Creator/StatsEditorPanel.gd")
const MovesetEditorPanelScript := preload("res://src/Presentation/Creator/MovesetEditorPanel.gd")
const AppearancePlaceholderPanelScript := preload("res://src/Presentation/Creator/AppearancePlaceholderPanel.gd")
const AiPersonalityPanelScript := preload("res://src/Presentation/Creator/AiPersonalityPanel.gd")
const ValidationReportPanelScript := preload("res://src/Presentation/Creator/ValidationReportPanel.gd")
const ImportExportPanelScript := preload("res://src/Presentation/Creator/ImportExportPanel.gd")
const CreatorPreviewPanelScript := preload("res://src/Presentation/Creator/CreatorPreviewPanel.gd")

var label: Label = null
var nav = MenuNavigationControllerScript.new()
var controller = CreatorModeControllerScript.new()
var editor_screen = WrestlerEditorScreenScript.new()
var stats_panel = StatsEditorPanelScript.new()
var moveset_panel = MovesetEditorPanelScript.new()
var appearance_panel = AppearancePlaceholderPanelScript.new()
var ai_panel = AiPersonalityPanelScript.new()
var validation_panel = ValidationReportPanelScript.new()
var import_export_panel = ImportExportPanelScript.new()
var preview_panel = CreatorPreviewPanelScript.new()
var screen: String = "landing"
var landing_fields: Array = ["create", "clone", "import", "edit_local", "back"]
var editor_fields: Array = ["identity", "stats", "moves", "ai", "appearance", "validate", "export", "save", "back"]


func _ready() -> void:
	var panel: ColorRect = ColorRect.new()
	panel.color = Color(0.08, 0.1, 0.12, 0.94)
	panel.position = Vector2(72.0, 58.0)
	panel.size = Vector2(824.0, 570.0)
	add_child(panel)
	label = Label.new()
	label.position = Vector2(102.0, 86.0)
	label.size = Vector2(764.0, 520.0)
	label.add_theme_color_override("font_color", Color("#edf3f6"))
	label.add_theme_font_size_override("font_size", 15)
	add_child(label)
	visible = false


func configure(content_database) -> void:
	controller.configure(content_database)
	screen = "landing"
	nav.configure(landing_fields, 0)
	_refresh()


func handle_menu(menu_command: Dictionary) -> Dictionary:
	var nav_result: Dictionary = nav.apply(menu_command)
	var field: String = str(nav_result.get("field", ""))
	var horizontal: int = int(nav_result.get("horizontal", 0))
	if screen == "editor" and horizontal != 0:
		_apply_horizontal(field, horizontal)
	if bool(nav_result.get("confirm", false)):
		var result: Dictionary = _confirm(field)
		if str(result.get("action", "none")) != "none":
			return result
	if bool(nav_result.get("cancel", false)):
		if screen == "landing":
			return { "action": "back" }
		_set_screen("landing")
	_refresh()
	return { "action": "none" }


func _confirm(field: String) -> Dictionary:
	if screen == "landing":
		match field:
			"create":
				controller.create_new()
				_set_screen("editor")
			"clone":
				controller.clone_first_base()
				_set_screen("editor")
			"import":
				controller.create_new("Imported Preview")
				controller.edit_state.last_message = "Import JSON parser is active in tools; sample draft loaded."
				_set_screen("editor")
			"edit_local":
				controller.create_new("Local Edit Draft")
				controller.edit_state.last_message = "Local custom edit list is planned; editable draft loaded."
				_set_screen("editor")
			"back":
				return { "action": "back" }
		return { "action": "none" }
	match field:
		"validate":
			controller.validate()
		"export":
			controller.export_json()
		"save":
			var save_result: Dictionary = controller.save()
			if bool(save_result.get("ok", false)):
				return { "action": "saved", "wrestlerId": controller.edit_state.saved_wrestler_id }
		"back":
			_set_screen("landing")
	return { "action": "none" }


func _apply_horizontal(field: String, horizontal: int) -> void:
	match field:
		"identity":
			controller.cycle_identity()
		"stats":
			controller.bump_stat("strength", horizontal * 5)
		"moves":
			controller.cycle_move()
		"ai":
			controller.bump_personality()
		"appearance":
			controller.cycle_appearance()


func _set_screen(next_screen: String) -> void:
	screen = next_screen
	nav.configure(landing_fields if screen == "landing" else editor_fields, 0)
	_refresh()


func _refresh() -> void:
	if label == null:
		return
	if screen == "landing":
		var cursor: String = landing_fields[nav.cursor_index]
		label.text = "\n".join([
			"Ringcraft Legends",
			"Creator Mode",
			"",
			"%s Create New Wrestler" % _mark(cursor, "create"),
			"%s Clone Existing Wrestler" % _mark(cursor, "clone"),
			"%s Import JSON Preview" % _mark(cursor, "import"),
			"%s Edit Local Custom Wrestler" % _mark(cursor, "edit_local"),
			"%s Back" % _mark(cursor, "back"),
			"",
			"Custom content saves to user://content_packs/local_custom."
		])
		return
	var cursor_editor: String = editor_fields[nav.cursor_index]
	var preview: Dictionary = controller.preview()
	var budget: Dictionary = controller.budget()
	var lines: Array[String] = editor_screen.header_lines(preview, controller.edit_state.last_message)
	lines.append("")
	for field: String in editor_fields:
		lines.append("%s %s" % [_mark(cursor_editor, field), field.capitalize()])
	lines.append("")
	lines.append_array(preview_panel.lines(preview))
	lines.append_array(stats_panel.lines(preview, budget))
	lines.append_array(moveset_panel.lines(preview))
	lines.append_array(ai_panel.lines(controller.draft))
	lines.append_array(appearance_panel.lines(preview))
	lines.append_array(validation_panel.lines(preview.get("validation", {})))
	lines.append_array(import_export_panel.lines(controller.edit_state.exported_json))
	lines.append("")
	lines.append("A/D: edit selected  Enter/K: action  Esc: back")
	label.text = "\n".join(lines)


static func _mark(cursor: String, field: String) -> String:
	return ">" if cursor == field else " "
