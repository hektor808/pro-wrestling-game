extends RefCounted
class_name MatchState

const RefereeServiceScript := preload("res://src/Rules/RefereeService.gd")
const MatchSimulationStepperScript := preload("res://src/Simulation/MatchSimulationStepper.gd")

@warning_ignore("shadowed_global_identifier")
var seed: int = 1
var rng: SeededRng = SeededRng.new(1)
var clock: MatchClock = MatchClock.new()
var ring: RingGeometry = RingGeometry.new()
var rules: MatchRules = MatchRules.new()
var event_log: EventLog = EventLog.new()
var wrestlers: Array[WrestlerState] = []
var moves: Array[Dictionary] = []
var move_lookup: Dictionary = {}
var crowd_heat: float = 0.0
var match_stage: String = "early"
var match_active: bool = true
var match_status: String = "active"
var winner_id: String = ""
var loser_id: String = ""
var finish_type: String = ""
var finish_move_id: String = ""
var finish_time_seconds: float = 0.0
var finish_frame: int = 0
var result_summary: String = ""
var last_near_fall_count: int = 0
var active_pin: Dictionary = {}
var active_submission: Dictionary = {}
var match_result = null
var outside_ring_state: Dictionary = {}
var debug_last_grapple: Dictionary = {}
var debug_last_strike: Dictionary = {}
var debug_last_referee: Dictionary = {}
var enable_ai_simulation: bool = false
var ai_memory: Dictionary = {}
var ai_debug: Dictionary = {}
var debug_last_ai: Dictionary = {}
var active_move_runtime: MoveRuntime = null
var presentation_binding_repository = null


static func create(seed_value: int, wrestler_a: Dictionary, wrestler_b: Dictionary, arena: Dictionary = {}, rules_data: Dictionary = {}, moves_data: Array = []) -> MatchState:
	var state := MatchState.new()
	state.seed = seed_value
	state.rng = SeededRng.new(seed_value)
	var ring_data: Dictionary = arena.get("ring", {})
	state.ring = RingGeometry.new(ring_data)
	state.rules = MatchRules.from_dictionary(rules_data)
	for move in moves_data:
		if typeof(move) == TYPE_DICTIONARY:
			state.moves.append(move)
	state._rebuild_move_lookup()
	state.wrestlers = [
		WrestlerState.from_definition(wrestler_a, Vector2(state.ring.width * 0.36, state.ring.depth * 0.5), 0),
		WrestlerState.from_definition(wrestler_b, Vector2(state.ring.width * 0.64, state.ring.depth * 0.5), 1)
	]
	for wrestler: WrestlerState in state.wrestlers:
		state.ai_memory[wrestler.id] = { "lastAction": "", "lastMoveId": "", "lastActionFrame": -9999, "repeatCount": 0, "decisions": [] }
	state.record_match_start()
	return state


func step(frames: int = 1) -> void:
	for i in range(frames):
		if match_status == "ended" or match_status == "draw":
			return
		clock.step()
		match_stage = clock.match_stage()
		for wrestler: WrestlerState in wrestlers:
			wrestler.is_in_rope_break_zone = ring.is_rope_break_available(wrestler.position)
			wrestler.recover_stamina()
			wrestler.tick_combat_timers()
		RefereeServiceScript.update(self, 1)
		debug_last_referee = RefereeServiceScript.get_debug_info(self)
		if not match_active:
			continue
		if enable_ai_simulation and clock.frame % MatchSimulationStepperScript.AI_TICK_FRAMES == 0:
			MatchSimulationStepperScript.step_cpu_pair(self)
			debug_last_ai = ai_debug.duplicate(true)
			continue
		if clock.frame % 45 == 0:
			_step_foundation_beat()


func record_match_start() -> void:
	var a_name := str(wrestlers[0].definition.get("name", wrestlers[0].id))
	var b_name := str(wrestlers[1].definition.get("name", wrestlers[1].id))
	_push_event({
		"type": "match_start",
		"actorId": null,
		"targetId": null,
		"message": "%s vs %s" % [a_name, b_name]
	})


func event_types() -> Array[String]:
	return event_log.event_types()


func to_debug_dictionary() -> Dictionary:
	var wrestler_debug: Array[Dictionary] = []
	for wrestler: WrestlerState in wrestlers:
		wrestler_debug.append(wrestler.to_debug_dictionary())
	return {
		"seed": seed,
		"frame": clock.frame,
		"elapsedSeconds": clock.elapsed_seconds,
		"stage": match_stage,
		"matchStatus": match_status,
		"winnerId": winner_id,
		"loserId": loser_id,
		"finishType": finish_type,
		"resultSummary": result_summary,
		"crowdHeat": crowd_heat,
		"events": event_log.events.size(),
		"wrestlers": wrestler_debug,
		"lastGrapple": debug_last_grapple,
		"lastStrike": debug_last_strike,
		"referee": debug_last_referee,
		"ai": debug_last_ai,
		"matchResult": match_result.to_dictionary() if match_result != null else {},
		"activeMove": active_move_runtime.move_definition.get("id", "") if active_move_runtime != null else ""
	}


func find_wrestler(wrestler_id: String) -> WrestlerState:
	for wrestler: WrestlerState in wrestlers:
		if wrestler.id == wrestler_id:
			return wrestler
	return null


func find_move(move_id: String) -> Dictionary:
	return move_lookup.get(move_id, {})


func record_combat_event(partial: Dictionary) -> void:
	_push_event(partial)


func log_stamina_low(wrestler: WrestlerState) -> void:
	_push_event({
		"type": "stamina_low",
		"actorId": wrestler.id,
		"targetId": null,
		"result": "low_stamina",
		"message": "%s is running low on stamina" % wrestler.definition.get("name", wrestler.id),
		"debugPayload": { "stamina": wrestler.stamina }
	})


func run_debug_combat_demo() -> void:
	if wrestlers.size() < 2:
		return
	var attacker := wrestlers[0]
	var defender := wrestlers[1]
	attacker.position = Vector2(ring.width * 0.48, ring.depth * 0.5)
	defender.position = Vector2(ring.width * 0.52, ring.depth * 0.5)
	attacker.facing = 1
	defender.facing = -1
	attacker.facing_direction = attacker.facing
	defender.facing_direction = defender.facing
	var strike_move := find_move("jab_feint_palm")
	debug_last_strike = StrikeResolver.resolve(self, attacker, defender, strike_move)
	debug_last_grapple = GrappleResolver.resolve_contest(self, attacker, defender, 0.78, 0.58)
	attacker.current_state = CombatTypes.STATE_GRAPPLE_ADVANTAGE
	defender.current_state = CombatTypes.STATE_GRAPPLE_CONTEST
	active_move_runtime = MoveResolver.start_move(self, attacker, defender, "snap_hip_toss")
	if active_move_runtime != null and active_move_runtime.result == "move_started":
		MoveResolver.step_move(self, active_move_runtime, int(active_move_runtime.timing.get("impactFrame", 1)))
		var pin_result := RefereeServiceScript.start_pin(self, attacker.id, defender.id, "snap_hip_toss")
		if bool(pin_result.get("started", false)):
			clock.step(120)
			match_stage = clock.match_stage()
			RefereeServiceScript.update_pin(self, 120)
		if match_active and active_pin.is_empty():
			attacker.submission_setup_score = maxf(attacker.submission_setup_score, 45.0)
			defender.current_state = CombatTypes.STATE_GROUNDED
			defender.is_grounded = true
			RefereeServiceScript.start_submission(self, attacker.id, defender.id, "lantern_lock")
			clock.step(90)
			match_stage = clock.match_stage()
			RefereeServiceScript.update_submission(self, 90)
	debug_last_referee = RefereeServiceScript.get_debug_info(self)


func _step_foundation_beat() -> void:
	var actor_index := 0 if rng.next_float() < 0.5 else 1
	var actor := wrestlers[actor_index]
	var target := wrestlers[1 - actor_index]
	var roll := rng.next_float()
	var event_type := "movement"
	if roll >= 0.45 and roll < 0.68:
		event_type = "taunt"
	elif roll >= 0.68 and actor.stamina < 25.0:
		event_type = "stamina_low"
	elif roll >= 0.68:
		event_type = "comeback_trigger"

	if event_type == "movement":
		var dx := rng.range_float(-4.0, 4.0)
		var dy := rng.range_float(-2.0, 2.0)
		actor.position = ring.clamp_position(actor.position + Vector2(dx, dy))
		actor.stamina = StaminaModel.spend(actor.stamina, 1.5)
		actor.momentum = MomentumModel.gain(actor.momentum, 0.8)
	elif event_type == "taunt":
		actor.momentum = MomentumModel.gain(actor.momentum, 2.5 + actor.stat("showmanship") / 80.0)
		actor.spirit = SpiritModel.adjust(actor.spirit, 0.6)
		crowd_heat = clampf(crowd_heat + 0.8, 0.0, 100.0)
	elif event_type == "comeback_trigger":
		var comeback := actor.stat("comebackFactor") / 100.0
		actor.spirit = SpiritModel.adjust(actor.spirit, 0.7 + comeback)
		actor.momentum = MomentumModel.gain(actor.momentum, comeback)

	_push_event({
		"type": event_type,
		"actorId": actor.id,
		"targetId": target.id,
		"message": "%s %s" % [actor.definition.get("name", actor.id), event_type.replace("_", " ")],
		"debugPayload": {
			"modifiers": actor.action_modifiers(),
			"rngRoll": snappedf(roll, 0.00001)
		}
	})


func _push_event(partial: Dictionary) -> void:
	var actor := find_wrestler(str(partial.get("actorId", "")))
	var event_position := actor.position if actor != null else Vector2(ring.width * 0.5, ring.depth * 0.5)
	event_log.push_event({
		"timestamp": clock.elapsed_seconds,
		"frame": clock.frame,
		"type": partial.get("type", "unknown"),
		"actorId": partial.get("actorId", null),
		"targetId": partial.get("targetId", null),
		"moveId": partial.get("moveId", null),
		"ringZone": ring.zone_for(event_position),
		"stateBefore": partial.get("stateBefore", null),
		"stateAfter": partial.get("stateAfter", null),
		"staminaBefore": partial.get("staminaBefore", null),
		"staminaAfter": partial.get("staminaAfter", null),
		"momentumBefore": partial.get("momentumBefore", null),
		"momentumAfter": partial.get("momentumAfter", null),
		"damageDelta": partial.get("damageDelta", null),
		"result": partial.get("result", null),
		"message": partial.get("message", ""),
		"debugPayload": partial.get("debugPayload", {})
	})


func _rebuild_move_lookup() -> void:
	move_lookup.clear()
	for move: Dictionary in moves:
		move_lookup[str(move.get("id", ""))] = move
