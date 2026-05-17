extends RefCounted
class_name AnimationStateBridge

const PoseStateScript := preload("res://src/Presentation/Animation/PoseState.gd")
const MovePresentationBindingScript := preload("res://src/Presentation/Animation/MovePresentationBinding.gd")


static func pose_for(match_state, wrestler) -> Dictionary:
	var move_definition: Dictionary = match_state.find_move(str(wrestler.current_move_id)) if match_state != null else {}
	var repository = match_state.presentation_binding_repository if match_state != null else null
	var binding: Dictionary = MovePresentationBindingScript.from_repository(move_definition, repository)
	var phase: String = phase_for_state(str(wrestler.current_state))
	var pose_preset: Dictionary = pose_preset_for(binding, phase, pose_key_for(wrestler), repository)
	return PoseStateScript.make(
		wrestler.id,
		str(wrestler.current_state),
		phase,
		str(pose_preset.get("id", pose_key_for(wrestler))),
		animation_key_for(binding, phase),
		str(binding.get("impactCue", "")) if phase == "impact" else "",
		wrestler.facing,
		wrestler.is_grounded,
		offset_for(wrestler) + offset_from_pose(pose_preset, wrestler.facing),
		scale_for(wrestler) * float(pose_preset.get("scale", 1.0)),
		str(pose_preset.get("tintHint", tint_for(wrestler)))
	)


static func phase_for_state(state: String) -> String:
	if ["move_startup", "striking_startup", "grapple_start"].has(state):
		return "startup"
	if ["move_execution", "striking_active", "grapple_contest"].has(state):
		return "execution"
	if state == "move_impact":
		return "impact"
	if ["move_recovery", "striking_recovery"].has(state):
		return "recovery"
	if ["pinning", "pinned"].has(state):
		return "pin"
	if ["submitting", "submitted"].has(state):
		return "submission"
	if ["selling", "grounded", "stunned"].has(state):
		return "sell"
	return "neutral"


static func pose_key_for(wrestler) -> String:
	var state: String = str(wrestler.current_state)
	if state == "moving":
		return "walk"
	if ["striking_startup", "striking_active", "striking_recovery"].has(state):
		return "strike"
	if ["grapple_start", "grapple_contest", "grapple_advantage"].has(state):
		return "lockup"
	if state == "move_startup":
		return "windup"
	if state == "move_execution":
		return "engaged"
	if state == "move_impact":
		return "impact"
	if state == "move_recovery":
		return "recover"
	if ["reversed", "selling"].has(state):
		return "sell"
	if state == "grounded" or wrestler.is_grounded:
		return "grounded"
	if ["pinning", "pinned"].has(state):
		return "pin"
	if ["submitting", "submitted"].has(state):
		return "submission"
	if state == "stunned":
		return "stunned"
	return "idle"


static func animation_key_for(binding: Dictionary, phase: String) -> String:
	if ["startup", "execution", "impact"].has(phase):
		return str(binding.get("attackerAnimation", "idle"))
	if phase == "recovery":
		return str(binding.get("recoveryCue", "recover"))
	return str(binding.get("fallbackAnimation", "idle"))


static func pose_preset_for(binding: Dictionary, phase: String, fallback_pose_id: String, repository) -> Dictionary:
	var pose: Dictionary = {}
	match phase:
		"startup":
			pose = binding.get("startupPose", {})
		"execution":
			pose = binding.get("executionPose", {})
		"impact":
			pose = binding.get("impactPose", {})
		"recovery":
			pose = binding.get("recoveryPose", {})
		"sell":
			pose = binding.get("defenderSellPose", {})
	if not pose.is_empty():
		return pose
	if repository != null:
		return repository.get_pose(fallback_pose_id)
	return { "id": fallback_pose_id, "scale": 1.0, "offset": { "x": 0.0, "y": 0.0 }, "tintHint": tint_for_id(fallback_pose_id) }


static func offset_from_pose(pose: Dictionary, facing: int) -> Vector2:
	var offset = pose.get("offset", {})
	if typeof(offset) != TYPE_DICTIONARY:
		return Vector2.ZERO
	return Vector2(float(offset.get("x", 0.0)) * float(facing), float(offset.get("y", 0.0)))


static func tint_for_id(pose_id: String) -> String:
	if pose_id.contains("impact"):
		return "impact"
	if pose_id.contains("sell") or pose_id == "grounded" or pose_id == "stunned":
		return "hurt"
	if pose_id.contains("pin"):
		return "pin"
	if pose_id.contains("submission"):
		return "submission"
	return "normal"


static func offset_for(wrestler) -> Vector2:
	var state: String = str(wrestler.current_state)
	if ["move_startup", "striking_startup"].has(state):
		return Vector2(-2.0 * float(wrestler.facing), 0.0)
	if ["move_impact", "striking_active"].has(state):
		return Vector2(4.0 * float(wrestler.facing), -2.0)
	if ["selling", "stunned"].has(state):
		return Vector2(-3.0 * float(wrestler.facing), 3.0)
	if state == "grounded" or wrestler.is_grounded:
		return Vector2(0.0, 8.0)
	return Vector2.ZERO


static func scale_for(wrestler) -> float:
	var state: String = str(wrestler.current_state)
	if ["move_impact", "striking_active"].has(state):
		return 1.12
	if ["grounded", "pinned", "submitted"].has(state) or wrestler.is_grounded:
		return 0.78
	if ["move_startup", "grapple_advantage"].has(state):
		return 1.06
	return 1.0


static func tint_for(wrestler) -> String:
	var state: String = str(wrestler.current_state)
	if state == "move_impact":
		return "impact"
	if ["selling", "stunned"].has(state):
		return "hurt"
	if ["pinning", "pinned"].has(state):
		return "pin"
	if ["submitting", "submitted"].has(state):
		return "submission"
	return "normal"
