extends RefCounted
class_name MoveRuntime

var result: String = ""
var move_definition: Dictionary = {}
var attacker_id: String = ""
var defender_id: String = ""
var frame: int = 0
var timing: Dictionary = {}
var phase: String = "startup"
var impact_applied: bool = false
var finished: bool = false
var requirement: Dictionary = {}


static func started(move_definition_value: Dictionary, attacker: WrestlerState, defender: WrestlerState, timing_value: Dictionary, requirement_value: Dictionary) -> MoveRuntime:
	var runtime := MoveRuntime.new()
	runtime.result = "move_started"
	runtime.move_definition = move_definition_value.duplicate(true)
	runtime.attacker_id = attacker.id
	runtime.defender_id = defender.id
	runtime.timing = timing_value.duplicate(true)
	runtime.requirement = requirement_value.duplicate(true)
	return runtime


static func blocked(requirement_value: Dictionary) -> MoveRuntime:
	var runtime := MoveRuntime.new()
	runtime.result = "move_blocked_invalid_requirement"
	runtime.requirement = requirement_value.duplicate(true)
	runtime.finished = true
	return runtime
