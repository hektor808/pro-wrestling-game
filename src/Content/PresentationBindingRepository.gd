extends RefCounted
class_name PresentationBindingRepository

var bindings: Array[Dictionary] = []
var pose_presets: Array[Dictionary] = []
var impact_cues: Array[Dictionary] = []
var binding_lookup: Dictionary = {}
var pose_lookup: Dictionary = {}
var cue_lookup: Dictionary = {}
var fallback_binding_id: String = "fallback_grapple"
var fallback_pose_id: String = "idle"
var fallback_cue_id: String = "medium_hit"


func configure(binding_data: Array[Dictionary], pose_data: Array[Dictionary], cue_data: Array[Dictionary]) -> void:
	bindings = binding_data.duplicate(true)
	pose_presets = pose_data.duplicate(true)
	impact_cues = cue_data.duplicate(true)
	binding_lookup.clear()
	pose_lookup.clear()
	cue_lookup.clear()
	for binding: Dictionary in bindings:
		if str(binding.get("id", "")) == fallback_binding_id or str(binding.get("moveId", "")) == "*":
			binding_lookup[fallback_binding_id] = binding
		var move_id: String = str(binding.get("moveId", ""))
		if not move_id.is_empty() and move_id != "*":
			binding_lookup[move_id] = binding
	for pose: Dictionary in pose_presets:
		pose_lookup[str(pose.get("id", ""))] = pose
	for cue: Dictionary in impact_cues:
		cue_lookup[str(cue.get("id", ""))] = cue


func get_presentation_binding(move_id: String) -> Dictionary:
	if binding_lookup.has(move_id):
		return binding_lookup[move_id].duplicate(true)
	if binding_lookup.has(fallback_binding_id):
		return binding_lookup[fallback_binding_id].duplicate(true)
	return {}


func has_binding_for(move_id: String) -> bool:
	return binding_lookup.has(move_id) or binding_lookup.has(fallback_binding_id)


func get_pose(id: String) -> Dictionary:
	if pose_lookup.has(id):
		return pose_lookup[id].duplicate(true)
	if pose_lookup.has(fallback_pose_id):
		return pose_lookup[fallback_pose_id].duplicate(true)
	return {}


func get_impact_cue(id: String) -> Dictionary:
	if cue_lookup.has(id):
		return cue_lookup[id].duplicate(true)
	if cue_lookup.has(fallback_cue_id):
		return cue_lookup[fallback_cue_id].duplicate(true)
	return {}


func summary() -> Dictionary:
	return {
		"bindings": bindings.size(),
		"posePresets": pose_presets.size(),
		"impactCues": impact_cues.size()
	}
