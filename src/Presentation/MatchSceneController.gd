extends Node2D
class_name MatchSceneController

const ContentDatabaseScript := preload("res://src/Core/ContentDatabase.gd")
const PlayerInputMapperScript := preload("res://src/Input/PlayerInputMapper.gd")
const PlayerCommandScript := preload("res://src/Input/PlayerCommand.gd")
const PlayerCommandExecutorScript := preload("res://src/Input/PlayerCommandExecutor.gd")
const RingViewScript := preload("res://src/Presentation/RingView.gd")
const WrestlerViewScript := preload("res://src/Presentation/WrestlerView.gd")
const CameraControllerScript := preload("res://src/Presentation/CameraController.gd")
const HudControllerScript := preload("res://src/Presentation/HudController.gd")
const DebugOverlayScript := preload("res://src/Presentation/DebugOverlay.gd")
const PauseMenuScript := preload("res://src/Presentation/PauseMenu.gd")
const ResultScreenScript := preload("res://src/Presentation/ResultScreen.gd")
const MatchSetupControllerScript := preload("res://src/Presentation/Menu/MatchSetupController.gd")
const CreatorMenuControllerScript := preload("res://src/Presentation/Creator/CreatorMenuController.gd")
const EventFeedPresenterScript := preload("res://src/Presentation/Feedback/EventFeedPresenter.gd")
const FloatingTextPresenterScript := preload("res://src/Presentation/Feedback/FloatingTextPresenter.gd")
const ImpactFeedbackPresenterScript := preload("res://src/Presentation/Feedback/ImpactFeedbackPresenter.gd")
const ScreenShakeControllerScript := preload("res://src/Presentation/Feedback/ScreenShakeController.gd")
const MatchStateScript := preload("res://src/Core/MatchState.gd")
const RefereeServiceScript := preload("res://src/Rules/RefereeService.gd")
const AiControllerScript := preload("res://src/AI/AiController.gd")

const FIXED_DELTA: float = 1.0 / 60.0
const AI_TICK_FRAMES: int = 18

var content_database = null
var match_state = null
var input_mapper = null
var ring_view = null
var camera_controller = null
var hud = null
var debug_overlay = null
var pause_menu = null
var result_screen = null
var match_setup = null
var creator_menu = null
var event_feed = null
var floating_text = null
var impact_feedback = null
var screen_shake = null
var wrestler_views: Array = []

var mode: String = "player_vs_cpu"
var flow_state: String = "setup"
var player_id: String = "mara_vale"
var cpu_id: String = "kade_summit"
var arena_id: String = "foundry_hall"
var ruleset_id: String = "standard_singles"
var current_seed: int = 12345
var paused: bool = false
var debug_visible: bool = false
var result_visible: bool = false
var accumulator: float = 0.0
var last_player_command: Dictionary = {}
var ring_rect: Rect2 = Rect2(Vector2(96.0, 146.0), Vector2(720.0, 430.0))


func _ready() -> void:
	input_mapper = PlayerInputMapperScript.new()
	_create_presentation_nodes()
	_load_content()
	match_setup.configure(content_database, player_id, cpu_id, current_seed, mode, arena_id, ruleset_id)
	_start_match(current_seed, mode)
	_show_setup()


func _process(delta: float) -> void:
	if match_state == null:
		return
	var command: Dictionary = input_mapper.poll(match_state.clock.frame)
	if flow_state == "creator":
		_handle_creator_command(command.get("menu", {}))
		_refresh_views()
		return
	if flow_state == "setup":
		_handle_setup_command(command.get("menu", {}))
		_refresh_views()
		return
	if flow_state == "result" and bool(command.get("menu", {}).get("confirm", false)):
		_show_setup()
		_refresh_views()
		return
	_handle_system_command(command)
	if paused:
		_refresh_views()
		return

	accumulator += delta
	var steps: int = 0
	var command_for_step: Dictionary = command
	while accumulator >= FIXED_DELTA and steps < 4:
		accumulator -= FIXED_DELTA
		_step_simulation(command_for_step)
		command_for_step = PlayerCommandScript.empty()
		steps += 1
	_refresh_views()


func _create_presentation_nodes() -> void:
	camera_controller = CameraControllerScript.new()
	add_child(camera_controller)
	ring_view = RingViewScript.new()
	add_child(ring_view)
	hud = HudControllerScript.new()
	add_child(hud)
	debug_overlay = DebugOverlayScript.new()
	add_child(debug_overlay)
	pause_menu = PauseMenuScript.new()
	add_child(pause_menu)
	result_screen = ResultScreenScript.new()
	add_child(result_screen)
	match_setup = MatchSetupControllerScript.new()
	add_child(match_setup)
	creator_menu = CreatorMenuControllerScript.new()
	add_child(creator_menu)
	event_feed = EventFeedPresenterScript.new()
	add_child(event_feed)
	floating_text = FloatingTextPresenterScript.new()
	add_child(floating_text)
	impact_feedback = ImpactFeedbackPresenterScript.new()
	add_child(impact_feedback)
	screen_shake = ScreenShakeControllerScript.new()
	add_child(screen_shake)


func _load_content() -> void:
	content_database = ContentDatabaseScript.new()
	if not content_database.load_base_content():
		push_error("Content load failed: %s" % "\n".join(content_database.errors))


func _start_match(seed_value: int, selected_mode: String) -> void:
	current_seed = seed_value
	mode = selected_mode
	paused = false
	result_visible = false
	accumulator = 0.0
	var wrestler_a: Dictionary = content_database.first_wrestler(player_id)
	var wrestler_b: Dictionary = content_database.first_wrestler(cpu_id)
	var arena: Dictionary = content_database.first_arena(arena_id)
	var rules: Dictionary = content_database.first_ruleset(ruleset_id)
	match_state = MatchStateScript.create(current_seed, wrestler_a, wrestler_b, arena, rules, content_database.moves)
	match_state.presentation_binding_repository = content_database.presentation_binding_repository
	match_state.enable_ai_simulation = false
	match_state.wrestlers[0].position = Vector2(match_state.ring.width * 0.35, match_state.ring.depth * 0.5)
	match_state.wrestlers[1].position = Vector2(match_state.ring.width * 0.65, match_state.ring.depth * 0.5)
	match_state.wrestlers[0].facing = 1
	match_state.wrestlers[1].facing = -1
	match_state.wrestlers[0].facing_direction = 1
	match_state.wrestlers[1].facing_direction = -1
	last_player_command = PlayerCommandScript.empty()
	flow_state = "match"
	_configure_views()
	_refresh_views()


func _configure_views() -> void:
	ring_view.configure(match_state, ring_rect)
	camera_controller.configure(match_state, ring_rect)
	for view in wrestler_views:
		view.queue_free()
	wrestler_views.clear()
	for index in range(match_state.wrestlers.size()):
		var wrestler_view = WrestlerViewScript.new()
		add_child(wrestler_view)
		wrestler_view.configure(match_state, index, ring_view, index == 0 and mode == "player_vs_cpu")
		wrestler_views.append(wrestler_view)
	floating_text.configure(match_state, ring_view)
	impact_feedback.configure(match_state, ring_view)


func _handle_system_command(command: Dictionary) -> void:
	var system: Dictionary = command.get("system", {})
	var debug_toggles: Dictionary = command.get("debugToggles", {})
	if bool(system.get("restartSameSeed", false)):
		_start_match(current_seed, mode)
		return
	if bool(system.get("restartNewSeed", false)):
		_start_match(current_seed + 1, mode)
		return
	if bool(system.get("toggleCpuDebug", false)):
		mode = "cpu_vs_cpu_debug" if mode == "player_vs_cpu" else "player_vs_cpu"
		_configure_views()
	if bool(command.get("menu", {}).get("setup", false)):
		_show_setup()
	if bool(system.get("pause", false)) or bool(system.get("debugPause", false)):
		paused = not paused
	if bool(system.get("frameStep", false)) and paused:
		_step_simulation(PlayerCommandScript.empty())
	if bool(debug_toggles.get("debugOverlay", false)):
		debug_visible = not debug_visible
	if bool(debug_toggles.get("eventLog", false)):
		debug_overlay.show_events = not debug_overlay.show_events
	if bool(debug_toggles.get("aiDebug", false)):
		debug_overlay.show_ai = not debug_overlay.show_ai


func _handle_setup_command(menu_command: Dictionary) -> void:
	match_setup.visible = true
	var setup_result: Dictionary = match_setup.handle_menu(menu_command)
	if setup_result.get("action", "") == "start":
		var selected: Dictionary = setup_result.get("setup", {})
		player_id = str(selected.get("playerId", player_id))
		cpu_id = str(selected.get("opponentId", cpu_id))
		arena_id = str(selected.get("arenaId", arena_id))
		ruleset_id = str(selected.get("rulesetId", ruleset_id))
		current_seed = int(selected.get("seed", current_seed))
		mode = str(selected.get("mode", mode))
		_start_match(current_seed, mode)
		flow_state = "match"
		match_setup.visible = false
	elif setup_result.get("action", "") == "creator":
		_show_creator()
	elif setup_result.get("action", "") == "cancel" and match_state != null:
		flow_state = "match"
		match_setup.visible = false


func _handle_creator_command(menu_command: Dictionary) -> void:
	if creator_menu == null:
		return
	creator_menu.visible = true
	var creator_result: Dictionary = creator_menu.handle_menu(menu_command)
	if creator_result.get("action", "") == "back":
		_show_setup()
	elif creator_result.get("action", "") == "saved":
		_reload_content_after_creator(str(creator_result.get("wrestlerId", "")))
		_show_setup()


func _show_setup() -> void:
	paused = true
	flow_state = "setup"
	if creator_menu != null:
		creator_menu.visible = false
	if match_setup != null:
		match_setup.configure(content_database, player_id, cpu_id, current_seed, mode, arena_id, ruleset_id)
		match_setup.visible = true


func _show_creator() -> void:
	paused = true
	flow_state = "creator"
	if match_setup != null:
		match_setup.visible = false
	if creator_menu != null:
		creator_menu.configure(content_database)
		creator_menu.visible = true


func _reload_content_after_creator(saved_wrestler_id: String) -> void:
	content_database.load_base_content()
	if not saved_wrestler_id.is_empty():
		player_id = saved_wrestler_id


func _step_simulation(command: Dictionary) -> void:
	if match_state == null or match_state.match_status == "ended" or match_state.match_status == "draw":
		return
	match_state.clock.step()
	match_state.match_stage = match_state.clock.match_stage()
	for wrestler in match_state.wrestlers:
		wrestler.is_in_rope_break_zone = match_state.ring.is_rope_break_available(wrestler.position)
		wrestler.recover_stamina()
		wrestler.tick_combat_timers()
	RefereeServiceScript.update(match_state, 1)
	match_state.debug_last_referee = RefereeServiceScript.get_debug_info(match_state)
	if not match_state.match_active or not match_state.active_pin.is_empty() or not match_state.active_submission.is_empty():
		return

	if mode == "cpu_vs_cpu_debug":
		if match_state.clock.frame % AI_TICK_FRAMES == 0:
			AiControllerScript.tick(match_state, match_state.wrestlers[0].id, match_state.wrestlers[1].id)
			if match_state.match_active and match_state.active_pin.is_empty() and match_state.active_submission.is_empty():
				AiControllerScript.tick(match_state, match_state.wrestlers[1].id, match_state.wrestlers[0].id)
			match_state.debug_last_ai = match_state.ai_debug.duplicate(true)
		return

	last_player_command = command
	PlayerCommandExecutorScript.execute(match_state, player_id, cpu_id, command)
	if match_state.match_active and match_state.active_pin.is_empty() and match_state.active_submission.is_empty() and match_state.clock.frame % AI_TICK_FRAMES == 0:
		AiControllerScript.tick(match_state, cpu_id, player_id)
		match_state.debug_last_ai = match_state.ai_debug.duplicate(true)


func _refresh_views() -> void:
	if match_state == null:
		return
	ring_view.show_debug_zones = debug_visible
	ring_view.queue_redraw()
	var shake_offset: Vector2 = screen_shake.update_from(match_state) if screen_shake != null and not paused else Vector2.ZERO
	camera_controller.refresh(shake_offset)
	for view in wrestler_views:
		view.refresh()
	hud.update_from(match_state, mode, paused)
	debug_overlay.visible = debug_visible
	debug_overlay.update_from(match_state, last_player_command, mode)
	pause_menu.visible = paused and match_state.match_active and flow_state != "setup" and flow_state != "creator"
	if creator_menu != null:
		creator_menu.visible = flow_state == "creator"
	if event_feed != null:
		event_feed.compact = not debug_visible
		event_feed.update_from(match_state)
	if floating_text != null:
		floating_text.update_from(match_state)
	if impact_feedback != null:
		impact_feedback.update_from(match_state)
	if not match_state.match_active and match_state.match_result != null:
		flow_state = "result"
		result_visible = true
		result_screen.visible = true
		result_screen.update_from(match_state)
	else:
		result_screen.visible = false
