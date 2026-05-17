extends RefCounted
class_name PlayerInputMapper

const ControlSchemeScript := preload("res://src/Input/ControlScheme.gd")
const InputBufferScript := preload("res://src/Input/InputBuffer.gd")
const PlayerCommandScript := preload("res://src/Input/PlayerCommand.gd")
const GrappleTimingInputScript := preload("res://src/Input/GrappleTimingInput.gd")

var buffer = InputBufferScript.new(10, 4)
var strong_latched: bool = false


func _init() -> void:
	ControlSchemeScript.ensure_default_actions()


func poll(frame: int) -> Dictionary:
	var command: Dictionary = PlayerCommandScript.empty()
	buffer.clear_expired(frame)
	if Input.is_action_just_pressed("strong_modifier"):
		strong_latched = true
	command["moveVector"] = Vector2(
		Input.get_action_strength("move_right") - Input.get_action_strength("move_left"),
		Input.get_action_strength("move_down") - Input.get_action_strength("move_up")
	)
	command["strongModifier"] = Input.is_action_pressed("strong_modifier") or strong_latched
	command["runModifier"] = Input.is_action_pressed("run_modifier")

	for action_id: String in [
		PlayerCommandScript.ACTION_STRIKE_LIGHT,
		PlayerCommandScript.ACTION_GRAPPLE,
		PlayerCommandScript.ACTION_PIN_CONTEXT,
		PlayerCommandScript.ACTION_SUBMISSION_CONTEXT,
		PlayerCommandScript.ACTION_TAUNT,
		PlayerCommandScript.ACTION_REVERSAL_TIMING
	]:
		if Input.is_action_just_pressed(action_id):
			buffer.push(action_id, frame)

	var actions: Array = []
	for action_id: String in [
		PlayerCommandScript.ACTION_STRIKE_LIGHT,
		PlayerCommandScript.ACTION_GRAPPLE,
		PlayerCommandScript.ACTION_PIN_CONTEXT,
		PlayerCommandScript.ACTION_SUBMISSION_CONTEXT,
		PlayerCommandScript.ACTION_TAUNT,
		PlayerCommandScript.ACTION_REVERSAL_TIMING
	]:
		if buffer.consume(action_id, frame):
			actions.append(action_id)
	if actions.has(PlayerCommandScript.ACTION_GRAPPLE):
		command["grappleTimingQuality"] = GrappleTimingInputScript.quality_from_window(frame - 5, frame, frame + 5, frame)
		strong_latched = false
	if actions.has(PlayerCommandScript.ACTION_REVERSAL_TIMING):
		command["defenseTimingQuality"] = 0.78
	command["actions"] = actions
	command["menu"] = poll_menu()
	command["system"] = {
		"pause": Input.is_action_just_pressed("pause"),
		"restartSameSeed": Input.is_action_just_pressed("restart_same_seed"),
		"restartNewSeed": Input.is_action_just_pressed("restart_new_seed"),
		"toggleCpuDebug": Input.is_action_just_pressed("toggle_cpu_debug"),
		"debugPause": Input.is_action_just_pressed("debug_pause"),
		"frameStep": Input.is_action_just_pressed("frame_step")
	}
	command["debugToggles"] = {
		"debugOverlay": Input.is_action_just_pressed("toggle_debug"),
		"eventLog": Input.is_action_just_pressed("toggle_event_log"),
		"aiDebug": Input.is_action_just_pressed("toggle_ai_debug")
	}
	return command


func poll_menu() -> Dictionary:
	return {
		"navigate": Vector2(
			Input.get_action_strength("menu_right") - Input.get_action_strength("menu_left"),
			Input.get_action_strength("menu_down") - Input.get_action_strength("menu_up")
		),
		"confirm": Input.is_action_just_pressed("menu_confirm"),
		"cancel": Input.is_action_just_pressed("menu_cancel"),
		"setup": Input.is_action_just_pressed("match_setup")
	}
