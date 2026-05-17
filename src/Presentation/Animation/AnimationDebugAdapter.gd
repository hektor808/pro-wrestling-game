extends RefCounted
class_name AnimationDebugAdapter

const AnimationStateBridgeScript := preload("res://src/Presentation/Animation/AnimationStateBridge.gd")


static func build(match_state) -> Array[Dictionary]:
	var result: Array[Dictionary] = []
	if match_state == null:
		return result
	for wrestler in match_state.wrestlers:
		result.append(AnimationStateBridgeScript.pose_for(match_state, wrestler))
	return result
