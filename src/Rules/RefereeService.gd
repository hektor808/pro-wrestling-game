extends RefCounted
class_name RefereeService

const PinfallResolverScript := preload("res://src/Rules/PinfallResolver.gd")
const SubmissionResolverScript := preload("res://src/Rules/SubmissionResolver.gd")
const RopeBreakResolverScript := preload("res://src/Rules/RopeBreakResolver.gd")
const CountOutResolverScript := preload("res://src/Rules/CountOutResolver.gd")
const MatchEndResolverScript := preload("res://src/Rules/MatchEndResolver.gd")


static func update(match_state: MatchState, delta_frames: int = 1) -> void:
	if match_state.match_status == "ended" or match_state.match_status == "draw":
		return
	if not match_state.active_pin.is_empty():
		PinfallResolverScript.update_pin(match_state, delta_frames)
	if not match_state.active_submission.is_empty():
		SubmissionResolverScript.update_submission(match_state, delta_frames)
	check_time_limit(match_state)


static func can_start_pin(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, context: Dictionary = {}) -> Dictionary:
	return PinfallResolverScript.can_start_pin(match_state, attacker, defender, context)


static func start_pin(match_state: MatchState, attacker_id: String, defender_id: String, source_move_id: String = "") -> Dictionary:
	return PinfallResolverScript.start_pin(match_state, attacker_id, defender_id, source_move_id)


static func update_pin(match_state: MatchState, delta_frames: int = 1) -> Dictionary:
	return PinfallResolverScript.update_pin(match_state, delta_frames)


static func can_start_submission(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, move_id: String = "", context: Dictionary = {}) -> Dictionary:
	return SubmissionResolverScript.can_start_submission(match_state, attacker, defender, move_id, context)


static func start_submission(match_state: MatchState, attacker_id: String, defender_id: String, move_id: String = "") -> Dictionary:
	return SubmissionResolverScript.start_submission(match_state, attacker_id, defender_id, move_id)


static func update_submission(match_state: MatchState, delta_frames: int = 1) -> Dictionary:
	return SubmissionResolverScript.update_submission(match_state, delta_frames)


static func check_rope_break(match_state: MatchState, defender_id: String) -> Dictionary:
	return RopeBreakResolverScript.check(match_state, defender_id, {})


static func check_time_limit(match_state: MatchState) -> Dictionary:
	if not match_state.match_active or match_state.match_result != null:
		return { "ended": false, "reason": "match_not_active" }
	if match_state.rules.time_limit_seconds <= 0:
		return { "ended": false, "reason": "no_time_limit" }
	if match_state.clock.elapsed_seconds < float(match_state.rules.time_limit_seconds):
		return { "ended": false, "reason": "time_remaining" }
	return MatchEndResolverScript.end_match(match_state, "", "", "time_limit_draw", "", "Time limit draw", true)


static func check_count_out(match_state: MatchState) -> Dictionary:
	return CountOutResolverScript.check_count_out(match_state)


static func end_match(match_state: MatchState, winner_id: String, loser_id: String, finish_type: String, finish_move_id: String = "", reason: String = "") -> Dictionary:
	return MatchEndResolverScript.end_match(match_state, winner_id, loser_id, finish_type, finish_move_id, reason, false)


static func get_debug_info(match_state: MatchState) -> Dictionary:
	var rope_status: Array[Dictionary] = []
	for wrestler: WrestlerState in match_state.wrestlers:
		rope_status.append({
			"id": wrestler.id,
			"available": match_state.ring.is_rope_break_available(wrestler.position),
			"ringZone": match_state.ring.zone_for(wrestler.position)
		})
	return {
		"matchStatus": match_state.match_status,
		"winnerId": match_state.winner_id,
		"loserId": match_state.loser_id,
		"finishType": match_state.finish_type,
		"lastNearFallCount": match_state.last_near_fall_count,
		"activePin": match_state.active_pin.duplicate(true),
		"activeSubmission": match_state.active_submission.duplicate(true),
		"ropeBreakStatus": rope_status,
		"matchResult": match_state.match_result.to_dictionary() if match_state.match_result != null else {}
	}
