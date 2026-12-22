// UNIQUE COMBAT - Phase 22. Touch input rules: pointer routing for many fingers at once, virtual stick maths, camera drag, aim assist limits, layout validation, input device hot swap.
// AUTHORITY ROLE: CLIENT only; aim assist strength is reported to the server so abuse is visible, and the server limits it (see UCRules::AimAssistServerCap).
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <set>
#include <string>
#include <vector>
namespace UCRules {
enum class ETouchRole : uint8_t { None, MoveStick, LookDrag, Button, Slider };
struct FTouchZone { std::string Id; ETouchRole Role = ETouchRole::Button; double X = 0, Y = 0, W = 0, H = 0; int Layer = 0; bool bVisible = true; bool Hit(double PX, double PY) const { return bVisible && PX >= X && PX <= X + W && PY >= Y && PY <= Y + H; } };
/** Each finger belongs to the first zone it lands on (highest layer wins) until it lifts; fingers never switch zones while down, so a thumb sliding off a button does not start looking around. */
class FTouchRouter
{
public:
	void SetZones(std::vector<FTouchZone> Z) { Zones = std::move(Z); }
	/** Returns the zone id, or empty if the touch lands on nothing (an unmapped touch becomes camera look when the right half is empty). */
	std::string Down(int Finger, double X, double Y)
	{
		const FTouchZone* Best = nullptr; for (const FTouchZone& Z : Zones) if (Z.Hit(X, Y) && (!Best || Z.Layer > Best->Layer)) Best = &Z;
		std::string Id = Best ? Best->Id : (X > Width * 0.4 ? "look" : ""); if (Id.empty()) return Id;
		Owner[Finger] = Id; return Id; }
	void Up(int Finger) { Owner.erase(Finger); }
	void Cancel() { Owner.clear(); }   // the system took the touches (call, notification): nothing stays held
	std::string Of(int Finger) const { auto I = Owner.find(Finger); return I == Owner.end() ? "" : I->second; }
	size_t Fingers() const { return Owner.size(); }
	double Width = 1280;
private:
	std::vector<FTouchZone> Zones; std::map<int, std::string> Owner;
};
struct FStickOut { double X = 0, Y = 0, Mag = 0; bool bSprintLatched = false; };
/** Virtual stick: dead zone, response curve, and a sprint latch when pushed to the edge for a moment. */
struct FVirtualStick
{
	double Radius = 90, Dead = 0.12, Curve = 1.4, LatchAt = 0.95, LatchSeconds = 0.35, HeldAtEdge = 0; bool bLatched = false;
	FStickOut Update(double DX, double DY, double Dt)
	{
		double M = std::sqrt(DX * DX + DY * DY) / Radius; FStickOut O; if (M != M) return O; M = std::min(M, 1.0);
		if (M < Dead) { HeldAtEdge = 0; bLatched = false; return O; }
		const double Scaled = (M - Dead) / (1 - Dead); const double Out = std::pow(Scaled, Curve); const double Len = std::sqrt(DX * DX + DY * DY);
		O.X = DX / Len * Out; O.Y = DY / Len * Out; O.Mag = Out; if (M >= LatchAt) { HeldAtEdge += Dt; if (HeldAtEdge >= LatchSeconds) bLatched = true; } else { HeldAtEdge = 0; }
		O.bSprintLatched = bLatched; return O;
	}
};
/** Camera drag: pixels to degrees with a sensitivity and a per-frame limit so a hitch cannot spin the view. */
inline double DragToDegrees(double Pixels, double Sens, double DegPerPixel = 0.12, double MaxPerFrame = 45) { return std::max(-MaxPerFrame, std::min(MaxPerFrame, Pixels * Sens * DegPerPixel)); }
// ----- aim assist: bounded on the client, capped on the server
struct FAimAssist { double Strength = 0.35; double MaxPullDegPerSec = 40; double RangeCm = 4000; };
/** Pull toward a target in degrees this frame. Zero when outside range, when the player is not aiming, or when the target is behind a wall; never more than the cap. */
inline double AimAssistPull(const FAimAssist& A, double ErrorDeg, double RangeCm, bool bAiming, bool bVisible, double Dt)
{
	if (!bAiming || !bVisible || RangeCm > A.RangeCm || RangeCm < 0 || std::abs(ErrorDeg) > 6) return 0;   // only helps when already close to the target
	const double Want = ErrorDeg * A.Strength; const double Cap = A.MaxPullDegPerSec * Dt; const double Mag = std::min(std::abs(Want), Cap); return Want < 0 ? -Mag : Mag;
}
/** The server accepts strength reports only up to this cap per device class and rejects (and logs) anything above it. */
inline double AimAssistServerCap(bool bTouch, bool bController) { return bTouch ? 0.5 : bController ? 0.4 : 0.0; }
inline bool AimAssistReportOk(double ReportedStrength, bool bTouch, bool bController) { return ReportedStrength >= 0 && ReportedStrength <= AimAssistServerCap(bTouch, bController); }
/** Gyro: angular velocity (deg/s) times sensitivity, with a tiny dead band so a resting phone does not drift. */
inline double GyroDegrees(double DegPerSec, double Sens, double Dt, double DeadBand = 0.4) { return std::abs(DegPerSec) < DeadBand ? 0 : DegPerSec * Sens * Dt; }
// ----- layout files
struct FTouchLayoutItem { std::string Id; double X = 0, Y = 0, Scale = 1, Opacity = 0.8; };
/** Saved layouts are validated on load. Items must stay on screen, keep a 48 dp target, keep opacity readable, and must not overlap; anything wrong gives the default layout back. Returns problem strings. */
inline std::vector<std::string> ValidateTouchLayout(const std::vector<FTouchLayoutItem>& Items, double ScreenW, double ScreenH, const std::map<std::string, std::pair<double, double>>& BaseSize)
{
	std::vector<std::string> P; std::set<std::string> Seen;
	for (const FTouchLayoutItem& I : Items)
	{
		auto B = BaseSize.find(I.Id); if (B == BaseSize.end()) { P.push_back("unknown " + I.Id); continue; } if (!Seen.insert(I.Id).second) P.push_back("duplicate " + I.Id);
		const double W = B->second.first * I.Scale, H = B->second.second * I.Scale;
		if (I.Scale < 0.6 || I.Scale > 1.8 || I.Scale != I.Scale) P.push_back("scale " + I.Id); if (I.Opacity < 0.2 || I.Opacity > 1 || I.Opacity != I.Opacity) P.push_back("opacity " + I.Id);
		if (!(I.X >= 0 && I.Y >= 0 && I.X + W <= ScreenW && I.Y + H <= ScreenH)) P.push_back("offscreen " + I.Id); if (W < 48 || H < 48) P.push_back("target " + I.Id);
	}
	for (size_t A = 0; A < Items.size(); ++A) for (size_t C = A + 1; C < Items.size(); ++C) { auto BA = BaseSize.find(Items[A].Id), BC = BaseSize.find(Items[C].Id); if (BA == BaseSize.end() || BC == BaseSize.end()) continue;
		const double AW = BA->second.first * Items[A].Scale, AH = BA->second.second * Items[A].Scale, CW = BC->second.first * Items[C].Scale, CH = BC->second.second * Items[C].Scale;
		if (Items[A].X < Items[C].X + CW && Items[C].X < Items[A].X + AW && Items[A].Y < Items[C].Y + CH && Items[C].Y < Items[A].Y + AH) P.push_back("overlap " + Items[A].Id + "/" + Items[C].Id); }
	return P;
}
// ----- device hot swap
enum class EInputDevice : uint8_t { KeyboardMouse, Gamepad, Touch };
/** The prompts and HUD follow the last device that produced real input. Tiny stick noise (<0.25) and a mouse jitter under 2 px do not count. A hybrid (tablet with keyboard) never flips twice within a second. */
struct FInputDeviceTracker
{
	EInputDevice Now = EInputDevice::KeyboardMouse; double LastSwitch = -10; int Switches = 0;
	bool Input(EInputDevice D, double Strength, double Time) { if (D == Now) return false; if ((D == EInputDevice::Gamepad && Strength < 0.25) || (D == EInputDevice::KeyboardMouse && Strength < 2)) return false; if (Time - LastSwitch < 1.0) return false; Now = D; LastSwitch = Time; ++Switches; return true; }
};
}
