extends RefCounted
class_name MatchSimulationStepper

const AiControllerScript := preload("res://src/AI/AiController.gd")
const RefereeServiceScript := preload("res://src/Rules/RefereeService.gd")

const AI_TICK_FRAMES: int = 18


static func step_cpu_pair(match_state) -> void:
	if match_state.wrestlers.size() < 2 or not match_state.match_active:
		return
	if not match_state.active_pin.is_empty() or not match_state.active_submission.is_empty():
		return
	AiControllerScript.tick(match_state, match_state.wrestlers[0].id, match_state.wrestlers[1].id)
	if not match_state.match_active or not match_state.active_pin.is_empty() or not match_state.active_submission.is_empty():
		return
	AiControllerScript.tick(match_state, match_state.wrestlers[1].id, match_state.wrestlers[0].id)
	RefereeServiceScript.check_time_limit(match_state)


static func recover_and_unlock(match_state, frames: int = AI_TICK_FRAMES) -> void:
	for wrestler: WrestlerState in match_state.wrestlers:
		wrestler.recover_stamina()
		wrestler.tick_combat_timers(frames)
