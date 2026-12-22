// UNIQUE COMBAT - Engine-free input layout: contexts, default keys, conflicts. Key names are Unreal FKey names.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>
namespace UCRules {
enum class EInputContext : uint8_t { Ground, Airborne, Swim, Parachute, Vehicle, Build, Spectator, UI, Count };
inline int ContextPriority(EInputContext C) { static const int P[] = {0, 10, 10, 20, 20, 30, 40, 100}; return P[static_cast<int>(C)]; }
/** An exclusive context hides every context below it, so a click in a menu can never fire a gun. */
inline bool IsExclusive(EInputContext C) { return C == EInputContext::Spectator || C == EInputContext::UI; }

enum class EActionKind : uint8_t { Button, Stick, Mouse };
struct FBinding { const char* Action; EInputContext Context; const char* Key; const char* Pad; EActionKind Kind = EActionKind::Button; bool bRebindable = true; };
inline const std::vector<FBinding>& DefaultBindings()
{
	using C = EInputContext; using K = EActionKind;
	static const std::vector<FBinding> B = {
		{"MoveForward", C::Ground, "W", ""}, {"MoveBack", C::Ground, "S", ""}, {"MoveLeft", C::Ground, "A", ""}, {"MoveRight", C::Ground, "D", ""},
		{"MoveStick", C::Ground, "", "Gamepad_Left2D", K::Stick, false}, {"LookStick", C::Ground, "", "Gamepad_Right2D", K::Stick, false}, {"LookMouse", C::Ground, "Mouse2D", "", K::Mouse, false},
		// Jump stays here, not in Airborne: changing context would release a held jump and cut it short.
		{"Jump", C::Ground, "SpaceBar", "Gamepad_FaceButton_Bottom"}, {"Sprint", C::Ground, "LeftShift", "Gamepad_LeftThumbstick"}, {"Crouch", C::Ground, "LeftControl", "Gamepad_FaceButton_Right"},
		{"Fire", C::Ground, "LeftMouseButton", "Gamepad_RightTrigger"}, {"Aim", C::Ground, "RightMouseButton", "Gamepad_LeftTrigger"}, {"Reload", C::Ground, "R", "Gamepad_FaceButton_Left"},
		{"Interact", C::Ground, "E", "Gamepad_DPad_Up"}, {"SwapShoulder", C::Ground, "T", "Gamepad_RightThumbstick"}, {"Tool", C::Ground, "F", "Gamepad_FaceButton_Top"},
		{"Slot1", C::Ground, "One", ""}, {"Slot2", C::Ground, "Two", ""}, {"Slot3", C::Ground, "Three", ""}, {"Slot4", C::Ground, "Four", ""}, {"Slot5", C::Ground, "Five", ""},
		{"NextSlot", C::Ground, "MouseScrollDown", "Gamepad_RightShoulder"}, {"PrevSlot", C::Ground, "MouseScrollUp", "Gamepad_LeftShoulder"}, {"Drop", C::Ground, "X", "Gamepad_DPad_Left"},
		{"BuildMode", C::Ground, "B", "Gamepad_DPad_Down"}, {"CycleMaterial", C::Ground, "G", "Gamepad_DPad_Right"},
		{"PieceWall", C::Ground, "Z", ""}, {"PieceFloor", C::Ground, "C", ""}, {"PieceRamp", C::Ground, "V", ""}, {"PieceRoof", C::Ground, "N", ""},
		{"Menu", C::Ground, "Escape", "Gamepad_Special_Right"}, {"Map", C::Ground, "M", "Gamepad_Special_Left"}, {"Ping", C::Ground, "MiddleMouseButton", ""}, {"PingDanger", C::Ground, "H", ""}, {"DebugOverlay", C::Ground, "F1", "", K::Button, false},
		{"SwimUp", C::Swim, "SpaceBar", "Gamepad_FaceButton_Bottom"}, {"SwimDown", C::Swim, "LeftControl", "Gamepad_FaceButton_Right"},
		{"Deploy", C::Parachute, "SpaceBar", "Gamepad_FaceButton_Bottom"},
		{"VehicleForward", C::Vehicle, "W", "Gamepad_RightTrigger"}, {"VehicleBack", C::Vehicle, "S", "Gamepad_LeftTrigger"}, {"VehicleLeft", C::Vehicle, "A", ""}, {"VehicleRight", C::Vehicle, "D", ""},
		{"VehicleSteer", C::Vehicle, "", "Gamepad_Left2D", K::Stick, false}, {"Handbrake", C::Vehicle, "SpaceBar", "Gamepad_FaceButton_Bottom"}, {"ExitVehicle", C::Vehicle, "E", "Gamepad_DPad_Up"}, {"NextSeat", C::Vehicle, "Q", "Gamepad_FaceButton_Right"},
		{"BuildPlace", C::Build, "LeftMouseButton", "Gamepad_RightTrigger"}, {"NextPiece", C::Build, "MouseScrollDown", "Gamepad_RightShoulder"}, {"PrevPiece", C::Build, "MouseScrollUp", "Gamepad_LeftShoulder"},
		{"SpectateNext", C::Spectator, "LeftMouseButton", "Gamepad_RightShoulder"}, {"SpectatePrev", C::Spectator, "RightMouseButton", "Gamepad_LeftShoulder"}, {"SpectateView", C::Spectator, "V", "Gamepad_FaceButton_Top"},
		{"LookStick", C::Spectator, "", "Gamepad_Right2D", K::Stick, false}, {"LookMouse", C::Spectator, "Mouse2D", "", K::Mouse, false}, {"SpectateMenu", C::Spectator, "Escape", "Gamepad_Special_Right"},
		{"UIConfirm", C::UI, "Enter", "Gamepad_FaceButton_Bottom"}, {"UIBack", C::UI, "Escape", "Gamepad_FaceButton_Right"}, {"UITabLeft", C::UI, "Q", "Gamepad_LeftShoulder"}, {"UITabRight", C::UI, "E", "Gamepad_RightShoulder"}};
	return B;
}
/** Contexts that receive input, highest priority first. Duplicates are ignored. */
inline std::vector<EInputContext> ActiveContexts(std::vector<EInputContext> Stack)
{
	std::stable_sort(Stack.begin(), Stack.end(), [](EInputContext A, EInputContext B) { return ContextPriority(A) > ContextPriority(B); });
	std::vector<EInputContext> Out;
	for (const EInputContext C : Stack) { if (std::find(Out.begin(), Out.end(), C) != Out.end()) continue; Out.push_back(C); if (IsExclusive(C)) break; }
	return Out;
}
/** Two actions clash when they share a key in the same context. A higher context replacing a key is intended. Returns the clashing action or "". */
template <class FKeyOf> std::string FindConflict(const std::string& Action, const std::string& Key, FKeyOf&& KeyOf)
{
	if (Key.empty()) return "";
	for (const FBinding& Mine : DefaultBindings()) if (Action == Mine.Action)
		for (const FBinding& Other : DefaultBindings())
			if (Other.Context == Mine.Context && Action != Other.Action && (KeyOf(Other, false) == Key || KeyOf(Other, true) == Key)) return Other.Action;
	return "";
}
inline bool IsRebindable(const std::string& Action) { for (const FBinding& B : DefaultBindings()) if (Action == B.Action) return B.bRebindable; return false; }
/** Keys a player may not take: they would lock them out of the menus or the system. */
inline bool IsReservedKey(const std::string& Key) { return Key.empty() || Key == "Escape" || Key == "F1" || Key == "LeftCommand" || Key == "RightCommand" || Key == "Gamepad_Special_Right" || Key == "Mouse2D" || Key == "Tilde"; }

struct FStick2 { float X = 0, Y = 0; };
/** Radial dead zone, rescaled to start at zero, then a power curve. Direction is kept and length never exceeds 1. */
inline FStick2 StickResponse(float X, float Y, float DeadZone, float Exponent)
{
	const float L = std::hypot(X, Y); DeadZone = std::clamp(DeadZone, 0.f, 0.9f);
	if (!std::isfinite(L) || L <= DeadZone) return {};
	const float M = std::pow(std::min(1.f, (L - DeadZone) / (1.f - DeadZone)), std::clamp(Exponent, 0.5f, 4.f));
	return {X / L * M, Y / L * M};
}
/** Remembers a press for a short time. */
struct FInputBuffer { float Left = 0; void Press(float Window) { Left = Window; } bool Step(float Dt) { if (Left <= 0) return false; Left -= Dt; return Left <= 0; } /* true on the frame it runs out */ bool IsLive() const { return Left > 0; } void Clear() { Left = 0; } };
/** Hold or toggle button. Returns the new on/off state. */
struct FHoldToggle { bool bOn = false; bool Press(bool bToggle) { bOn = bToggle ? !bOn : true; return bOn; } bool Release(bool bToggle) { if (!bToggle) bOn = false; return bOn; } };
}
