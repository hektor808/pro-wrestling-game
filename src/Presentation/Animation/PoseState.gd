extends RefCounted
class_name PoseState


static func make(wrestler_id: String, state: String, phase: String, pose_key: String, animation_key: String, impact_cue: String, facing: int, grounded: bool, offset: Vector2 = Vector2.ZERO, scale: float = 1.0, tint: String = "normal") -> Dictionary:
	return {
		"wrestlerId": wrestler_id,
		"state": state,
		"phase": phase,
		"poseKey": pose_key,
		"animationKey": animation_key,
		"impactCue": impact_cue,
		"facing": facing,
		"grounded": grounded,
		"offset": offset,
		"scale": scale,
		"tint": tint
	}
