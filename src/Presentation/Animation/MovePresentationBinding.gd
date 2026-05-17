extends RefCounted
class_name MovePresentationBinding


static func from_move(move_definition: Dictionary) -> Dictionary:
	var animation: Dictionary = move_definition.get("animation", {})
	var category: String = str(move_definition.get("category", "neutral"))
	var fallback_base: String = "grapple/basic"
	if category.begins_with("strike"):
		fallback_base = "strike/basic"
	elif category == "submission":
		fallback_base = "submission/basic"
	return {
		"moveId": move_definition.get("id", ""),
		"displayName": move_definition.get("displayName", move_definition.get("id", "")),
		"attackerAnimation": animation.get("attackerAnimation", "%s_attacker" % fallback_base),
		"defenderAnimation": animation.get("defenderAnimation", "%s_defender" % fallback_base),
		"fallbackAnimation": animation.get("fallbackAnimation", fallback_base),
		"startupCue": animation.get("startupCue", "%s/startup" % category),
		"impactCue": animation.get("impactEffect", "impact_default"),
		"recoveryCue": animation.get("recoveryCue", "%s/recovery" % category),
		"soundCue": animation.get("soundCue", "")
	}


static func from_repository(move_definition: Dictionary, repository) -> Dictionary:
	var fallback: Dictionary = from_move(move_definition)
	if repository == null:
		return fallback
	var authored: Dictionary = repository.get_presentation_binding(str(move_definition.get("id", "")))
	if authored.is_empty():
		return fallback
	return _normalize_authored_binding(authored, fallback, repository)


static func _normalize_authored_binding(authored: Dictionary, fallback: Dictionary, repository) -> Dictionary:
	var impact_cue_id: String = str(authored.get("impactCueId", fallback.get("impactCue", "medium_hit")))
	var startup_pose_id: String = str(authored.get("startupPose", "move_startup"))
	var execution_pose_id: String = str(authored.get("executionPose", "move_execution"))
	var impact_pose_id: String = str(authored.get("impactPose", "move_impact"))
	var recovery_pose_id: String = str(authored.get("recoveryPose", "move_recovery"))
	var defender_sell_pose_id: String = str(authored.get("defenderSellPose", "sell_light"))
	return {
		"moveId": authored.get("moveId", fallback.get("moveId", "")),
		"displayName": fallback.get("displayName", authored.get("moveId", "")),
		"attackerAnimation": authored.get("attackerAnimationKey", fallback.get("attackerAnimation", "grapple/basic_attacker")),
		"defenderAnimation": authored.get("defenderAnimationKey", fallback.get("defenderAnimation", "grapple/basic_defender")),
		"fallbackAnimation": authored.get("fallbackAnimationKey", fallback.get("fallbackAnimation", "idle")),
		"startupCue": startup_pose_id,
		"impactCue": impact_cue_id,
		"recoveryCue": recovery_pose_id,
		"soundCue": authored.get("soundCueId", fallback.get("soundCue", "")),
		"startupPose": repository.get_pose(startup_pose_id),
		"executionPose": repository.get_pose(execution_pose_id),
		"impactPose": repository.get_pose(impact_pose_id),
		"recoveryPose": repository.get_pose(recovery_pose_id),
		"defenderSellPose": repository.get_pose(defender_sell_pose_id),
		"impactCueData": repository.get_impact_cue(impact_cue_id),
		"cameraCue": authored.get("cameraCue", "standard"),
		"screenShakeIntensity": float(authored.get("screenShakeIntensity", 0.0)),
		"floatingTextPriority": int(authored.get("floatingTextPriority", 30))
	}
