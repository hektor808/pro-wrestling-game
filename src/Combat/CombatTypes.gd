extends RefCounted
class_name CombatTypes

const STATE_NEUTRAL: String = "neutral"
const STATE_MOVING: String = "moving"
const STATE_STRIKING_STARTUP: String = "striking_startup"
const STATE_STRIKING_ACTIVE: String = "striking_active"
const STATE_STRIKING_RECOVERY: String = "striking_recovery"
const STATE_GRAPPLE_START: String = "grapple_start"
const STATE_GRAPPLE_CONTEST: String = "grapple_contest"
const STATE_GRAPPLE_ADVANTAGE: String = "grapple_advantage"
const STATE_MOVE_SELECTION_WINDOW: String = "move_selection_window"
const STATE_MOVE_STARTUP: String = "move_startup"
const STATE_MOVE_EXECUTION: String = "move_execution"
const STATE_MOVE_IMPACT: String = "move_impact"
const STATE_MOVE_RECOVERY: String = "move_recovery"
const STATE_REVERSED: String = "reversed"
const STATE_SELLING: String = "selling"
const STATE_GROUNDED: String = "grounded"
const STATE_PINNING: String = "pinning"
const STATE_PINNED: String = "pinned"
const STATE_SUBMITTING: String = "submitting"
const STATE_SUBMITTED: String = "submitted"
const STATE_STUNNED: String = "stunned"

const STRIKE_HIT: String = "hit"
const STRIKE_MISS: String = "miss"
const STRIKE_GLANCING_HIT: String = "glancing_hit"
const STRIKE_COUNTERED: String = "countered"
const STRIKE_BLOCKED: String = "blocked"

const GRAPPLE_ATTACKER_CLEAR: String = "attacker_advantage_clear"
const GRAPPLE_ATTACKER_NARROW: String = "attacker_advantage_narrow"
const GRAPPLE_DEFENDER_REVERSAL: String = "defender_reversal"
const GRAPPLE_NEUTRAL_BREAK: String = "neutral_break"
const GRAPPLE_STALEMATE: String = "stalemate"


static func is_action_locked(state: String) -> bool:
	return [
		STATE_STRIKING_STARTUP,
		STATE_STRIKING_ACTIVE,
		STATE_STRIKING_RECOVERY,
		STATE_GRAPPLE_START,
		STATE_GRAPPLE_CONTEST,
		STATE_MOVE_STARTUP,
		STATE_MOVE_EXECUTION,
		STATE_MOVE_IMPACT,
		STATE_MOVE_RECOVERY,
		STATE_PINNING,
		STATE_PINNED,
		STATE_SUBMITTING,
		STATE_SUBMITTED,
		STATE_STUNNED
	].has(state)
