extends CanvasLayer
class_name PauseMenu

var label: Label = null


func _ready() -> void:
	var panel: ColorRect = ColorRect.new()
	panel.color = Color(0.05, 0.07, 0.09, 0.78)
	panel.position = Vector2(282.0, 188.0)
	panel.size = Vector2(396.0, 220.0)
	add_child(panel)
	label = Label.new()
	label.position = Vector2(304.0, 210.0)
	label.size = Vector2(352.0, 180.0)
	label.add_theme_color_override("font_color", Color("#f3f6f8"))
	label.add_theme_font_size_override("font_size", 18)
	label.text = "Paused\n\nEsc/P: Resume\nR: Restart same seed\nT: Restart new seed\nM: Match setup\nF1: Toggle CPU debug\nTab: Debug overlay\nF3/F4: Event or AI debug"
	add_child(label)
	visible = false
