extends RefCounted
class_name MatchEndResolver

const MatchResultScript := preload("res://src/Rules/MatchResult.gd")


static func is_match_over(match_state: MatchState) -> bool:
	return match_state.match_result != null or match_state.match_status == "ended" or match_state.match_status == "draw"


static func end_match(match_state: MatchState, winner_id: String, loser_id: String, finish_type: String, finish_move_id: String = "", reason: String = "", is_draw: bool = false) -> Dictionary:
	if is_match_over(match_state):
		return { "ended": false, "reason": "already_ended", "matchResult": match_state.match_result.to_dictionary() if match_state.match_result != null else {} }

	match_state.match_active = false
	match_state.match_status = "draw" if is_draw else "ended"
	match_state.winner_id = winner_id
	match_state.loser_id = loser_id
	match_state.finish_type = finish_type
	match_state.finish_move_id = finish_move_id
	match_state.finish_time_seconds = match_state.clock.elapsed_seconds
	match_state.finish_frame = match_state.clock.frame
	match_state.result_summary = reason
	match_state.active_pin = {}
	match_state.active_submission = {}

	var digest := _event_digest(match_state)
	var snapshot := _stats_snapshot(match_state)
	var result = MatchResultScript.new()
	result.winner_id = winner_id
	result.loser_id = loser_id
	result.is_draw = is_draw
	result.finish_type = finish_type
	result.finish_move_id = finish_move_id
	result.finish_frame = match_state.clock.frame
	result.finish_time_seconds = snappedf(match_state.clock.elapsed_seconds, 0.001)
	result.finish_message = reason
	result.event_log_digest = digest.duplicate()
	result.stats_snapshot = snapshot.duplicate(true)
	match_state.match_result = result

	if finish_type == "time_limit_draw":
		match_state.record_combat_event({
			"type": "time_limit_draw",
			"actorId": null,
			"targetId": null,
			"result": "draw",
			"message": reason,
			"debugPayload": {
				"timeLimitSeconds": match_state.rules.time_limit_seconds,
				"elapsedSeconds": match_state.clock.elapsed_seconds
			}
		})

	var event_actor_id = null
	var event_target_id = null
	var event_move_id = null
	if not winner_id.is_empty():
		event_actor_id = winner_id
	if not loser_id.is_empty():
		event_target_id = loser_id
	if not finish_move_id.is_empty():
		event_move_id = finish_move_id
	match_state.record_combat_event({
		"type": "match_end",
		"actorId": event_actor_id,
		"targetId": event_target_id,
		"moveId": event_move_id,
		"result": finish_type,
		"message": reason,
		"debugPayload": result.to_dictionary()
	})
	return { "ended": true, "matchResult": result.to_dictionary() }


static func _event_digest(match_state: MatchState) -> Array[String]:
	var digest: Array[String] = []
	for event: Dictionary in match_state.event_log.latest(8):
		digest.append("%s:%s:%s:%s" % [
			event.get("frame", 0),
			event.get("type", ""),
			event.get("actorId", "none"),
			event.get("targetId", "none")
		])
	return digest


static func _stats_snapshot(match_state: MatchState) -> Array[Dictionary]:
	var snapshot: Array[Dictionary] = []
	for wrestler: WrestlerState in match_state.wrestlers:
		snapshot.append({
			"id": wrestler.id,
			"stamina": snappedf(wrestler.stamina, 0.001),
			"spirit": snappedf(wrestler.spirit, 0.001),
			"momentum": snappedf(wrestler.momentum, 0.001),
			"health": snappedf(wrestler.health, 0.001),
			"bodyDamage": wrestler.body_damage.to_dictionary()
		})
	return snapshot
