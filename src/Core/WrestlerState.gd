extends RefCounted
class_name WrestlerState

var id: String = ""
var slot: int = 0
var definition: Dictionary = {}
var position: Vector2 = Vector2.ZERO
var facing: int = 1
var facing_direction: int = 1
var health: float = 100.0
var stamina: float = 100.0
var spirit: float = 60.0
var momentum: float = 0.0
var crowd_heat: float = 0.0
var consciousness: float = 100.0
var balance_state: String = "stable"
var current_pose: String = "idle"
var current_intent: String = "neutral"
var current_state: String = "neutral"
var current_move_id: String = ""
var current_target_id: String = ""
var state_timer_frames: int = 0
var action_lock_frames: int = 0
var invulnerability_frames: int = 0
var reversal_window_frames: int = 0
var last_action_frame: int = -1
var combo_or_sequence_context: Dictionary = {}
var is_grounded: bool = false
var is_in_rope_break_zone: bool = false
var pin_setup_score: float = 0.0
var submission_setup_score: float = 0.0
var status_effects: Array[String] = []
var temporary_buffs: Array[String] = []
var temporary_debuffs: Array[String] = []
var temporary_modifiers: Array[Dictionary] = []
var body_damage: BodyDamage = BodyDamage.new()


static func from_definition(wrestler_definition: Dictionary, start_position: Vector2, slot_index: int) -> WrestlerState:
	var state := WrestlerState.new()
	state.id = str(wrestler_definition.get("id", "unknown"))
	state.slot = slot_index
	state.definition = wrestler_definition.duplicate(true)
	state.position = start_position
	state.facing = 1 if slot_index == 0 else -1
	state.facing_direction = state.facing
	return state


func stat(name: String, fallback: float = 50.0) -> float:
	return float(definition.get("stats", {}).get(name, fallback))


func recover_stamina(multiplier: float = 1.0) -> void:
	stamina = StaminaModel.recover(stamina, stat("recovery"), multiplier)


func is_action_locked() -> bool:
	return CombatTypes.is_action_locked(current_state) or action_lock_frames > 0


func tick_combat_timers(frames: int = 1) -> void:
	action_lock_frames = max(0, action_lock_frames - frames)
	invulnerability_frames = max(0, invulnerability_frames - frames)
	reversal_window_frames = max(0, reversal_window_frames - frames)
	if action_lock_frames == 0 and current_state in [
		CombatTypes.STATE_STRIKING_RECOVERY,
		CombatTypes.STATE_MOVE_RECOVERY,
		CombatTypes.STATE_REVERSED,
		CombatTypes.STATE_STUNNED
	]:
		current_state = CombatTypes.STATE_NEUTRAL


func action_modifiers() -> Dictionary:
	var leg_damage := body_damage.leg_average()
	var arm_damage := body_damage.arm_average()
	var torso_damage := body_damage.get_part("torso")
	var head_damage := body_damage.get_part("head")
	var stamina_ratio := clampf(stamina / 100.0, 0.0, 1.0)

	return {
		"movementSpeed": snappedf(clampf((0.7 + stat("speed") / 180.0) * (0.55 + stamina_ratio * 0.45) - leg_damage * 0.004, 0.2, 1.5), 0.001),
		"strikePower": snappedf(clampf(stat("strikingPower") * (0.62 + stamina_ratio * 0.38) - arm_damage * 0.22, 5.0, 130.0), 0.001),
		"grapplePower": snappedf(clampf(stat("grapplePower") * (0.55 + stamina_ratio * 0.45) + momentum * 0.08 - torso_damage * 0.28, 5.0, 140.0), 0.001),
		"reversalTiming": snappedf(clampf(stat("counterTiming") * (0.65 + stamina_ratio * 0.35) - head_damage * 0.12, 5.0, 130.0), 0.001),
		"kickoutResilience": snappedf(SpiritModel.kickout_resilience(spirit, stamina, stat("resilience"), head_damage, torso_damage), 0.001)
	}


func to_debug_dictionary() -> Dictionary:
	return {
		"id": id,
		"name": definition.get("name", id),
		"health": health,
		"stamina": stamina,
		"spirit": spirit,
		"momentum": momentum,
		"position": { "x": position.x, "y": position.y },
		"bodyDamage": body_damage.to_dictionary(),
		"pose": current_pose,
		"intent": current_intent,
		"combatState": current_state,
		"currentMoveId": current_move_id,
		"currentTargetId": current_target_id,
		"stateTimerFrames": state_timer_frames,
		"actionLockFrames": action_lock_frames,
		"reversalWindowFrames": reversal_window_frames,
		"isGrounded": is_grounded,
		"isInRopeBreakZone": is_in_rope_break_zone,
		"facingDirection": facing_direction,
		"pinSetupScore": pin_setup_score,
		"submissionSetupScore": submission_setup_score
	}
