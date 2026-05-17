extends RefCounted
class_name CpuMatchRunner

const MatchSimulationStepperScript := preload("res://src/Simulation/MatchSimulationStepper.gd")


static func run(match_state, max_frames: int = 3600) -> Dictionary:
	match_state.enable_ai_simulation = true
	while match_state.match_active and match_state.clock.frame < max_frames:
		match_state.step(MatchSimulationStepperScript.AI_TICK_FRAMES)
	return digest(match_state)


static func digest(match_state) -> Dictionary:
	var events: Array = match_state.event_log.events
	var event_types: Array[String] = match_state.event_log.event_types()
	return {
		"seed": match_state.seed,
		"winner": match_state.winner_id,
		"loser": match_state.loser_id,
		"isDraw": match_state.match_status == "draw",
		"finishType": match_state.finish_type,
		"finishMoveId": match_state.finish_move_id,
		"durationFrames": match_state.clock.frame,
		"durationSeconds": snappedf(match_state.clock.elapsed_seconds, 0.001),
		"totalEvents": events.size(),
		"pinAttempts": event_types.count("pin_start"),
		"submissions": event_types.count("submission_start"),
		"ropeBreaks": event_types.count("rope_break"),
		"nearFalls": event_types.count("near_fall"),
		"reversals": event_types.count("grapple_reversal"),
		"matchRatingProxy": _rating(match_state, event_types)
	}


static func _rating(match_state, event_types: Array[String]) -> float:
	return snappedf(clampf(match_state.clock.elapsed_seconds / 12.0 + float(event_types.count("near_fall")) * 9.0 + float(event_types.count("grapple_reversal")) * 5.0 + match_state.crowd_heat * 0.35 + (12.0 if not match_state.winner_id.is_empty() else 4.0), 0.0, 100.0), 0.001)
