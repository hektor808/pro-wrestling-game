extends RefCounted
class_name ControlScheme

const ACTIONS: Dictionary = {
	"move_up": [KEY_W, KEY_UP],
	"move_down": [KEY_S, KEY_DOWN],
	"move_left": [KEY_A, KEY_LEFT],
	"move_right": [KEY_D, KEY_RIGHT],
	"run_modifier": [KEY_SHIFT],
	"strike_light": [KEY_J],
	"grapple": [KEY_K],
	"pin_context": [KEY_L],
	"taunt": [KEY_U],
	"strong_modifier": [KEY_I],
	"submission_context": [KEY_O],
	"reversal_timing": [KEY_SPACE],
	"pause": [KEY_ESCAPE],
	"toggle_debug": [KEY_TAB],
	"restart_same_seed": [KEY_R],
	"restart_new_seed": [KEY_T],
	"debug_pause": [KEY_P],
	"toggle_cpu_debug": [KEY_F1],
	"frame_step": [KEY_F2],
	"toggle_event_log": [KEY_F3],
	"toggle_ai_debug": [KEY_F4],
	"menu_up": [KEY_W, KEY_UP],
	"menu_down": [KEY_S, KEY_DOWN],
	"menu_left": [KEY_A, KEY_LEFT],
	"menu_right": [KEY_D, KEY_RIGHT],
	"menu_confirm": [KEY_ENTER, KEY_K],
	"menu_cancel": [KEY_ESCAPE],
	"match_setup": [KEY_M]
}

const JOY_BUTTON_ACTIONS: Dictionary = {
	"strike_light": [JOY_BUTTON_X],
	"grapple": [JOY_BUTTON_A],
	"pin_context": [JOY_BUTTON_B],
	"taunt": [JOY_BUTTON_Y],
	"strong_modifier": [JOY_BUTTON_RIGHT_SHOULDER],
	"run_modifier": [JOY_BUTTON_LEFT_SHOULDER],
	"pause": [JOY_BUTTON_START],
	"toggle_debug": [JOY_BUTTON_BACK],
	"menu_confirm": [JOY_BUTTON_A],
	"menu_cancel": [JOY_BUTTON_B],
	"menu_up": [JOY_BUTTON_DPAD_UP],
	"menu_down": [JOY_BUTTON_DPAD_DOWN],
	"menu_left": [JOY_BUTTON_DPAD_LEFT],
	"menu_right": [JOY_BUTTON_DPAD_RIGHT]
}

const JOY_AXIS_ACTIONS: Dictionary = {
	"move_left": [{ "axis": JOY_AXIS_LEFT_X, "value": -1.0 }],
	"move_right": [{ "axis": JOY_AXIS_LEFT_X, "value": 1.0 }],
	"move_up": [{ "axis": JOY_AXIS_LEFT_Y, "value": -1.0 }],
	"move_down": [{ "axis": JOY_AXIS_LEFT_Y, "value": 1.0 }]
}


static func ensure_default_actions() -> void:
	for action_id: String in ACTIONS.keys():
		if not InputMap.has_action(action_id):
			InputMap.add_action(action_id, 0.5)
		if InputMap.action_get_events(action_id).is_empty():
			for key_code in ACTIONS[action_id]:
				var event: InputEventKey = InputEventKey.new()
				event.physical_keycode = key_code as Key
				InputMap.action_add_event(action_id, event)
			for button_index in JOY_BUTTON_ACTIONS.get(action_id, []):
				var button_event: InputEventJoypadButton = InputEventJoypadButton.new()
				button_event.button_index = button_index as JoyButton
				InputMap.action_add_event(action_id, button_event)
			for axis_data in JOY_AXIS_ACTIONS.get(action_id, []):
				var axis_event: InputEventJoypadMotion = InputEventJoypadMotion.new()
				axis_event.axis = axis_data.get("axis", JOY_AXIS_LEFT_X) as JoyAxis
				axis_event.axis_value = float(axis_data.get("value", 0.0))
				InputMap.action_add_event(action_id, axis_event)
