extends RefCounted
class_name PlayerCommand

const ACTION_STRIKE_LIGHT: String = "strike_light"
const ACTION_GRAPPLE: String = "grapple"
const ACTION_PIN_CONTEXT: String = "pin_context"
const ACTION_SUBMISSION_CONTEXT: String = "submission_context"
const ACTION_TAUNT: String = "taunt"
const ACTION_REVERSAL_TIMING: String = "reversal_timing"


static func empty() -> Dictionary:
	return {
		"moveVector": Vector2.ZERO,
		"actions": [],
		"strongModifier": false,
		"runModifier": false,
		"system": {},
		"debugToggles": {}
	}


static func with_action(action_id: String) -> Dictionary:
	var command: Dictionary = empty()
	command["actions"] = [action_id]
	return command
