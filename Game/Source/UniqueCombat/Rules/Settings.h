// UNIQUE COMBAT - Phase 16.5 and 16.13. Player settings: every option with its range, how it applies, saving with versions, apply and revert, key conflicts, and accessibility maths.
// AUTHORITY ROLE: CLIENT only. Nothing here reaches the server; the server never trusts a client setting for gameplay.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <map>
#include <set>
#include <sstream>
#include <string>
#include <vector>
namespace UCRules {
enum class ESettingKind : uint8_t { Bool, Float, Int, Choice };
enum class EApply : uint8_t { Live, OnApply, Restart };   // Live: at once. OnApply: after the Apply button (display). Restart: next launch.
struct FSettingDef { const char* Id; const char* Tab; ESettingKind Kind; double Min, Max, Default; EApply Apply; };
inline const std::vector<FSettingDef>& SettingDefs()
{
	using K = ESettingKind; using A = EApply;
	static const std::vector<FSettingDef> D = {
		{"window_mode", "video", K::Choice, 0, 2, 0, A::OnApply}, {"resolution_index", "video", K::Int, 0, 31, 0, A::OnApply}, {"frame_limit", "video", K::Choice, 0, 5, 1, A::Live}, {"vsync", "video", K::Bool, 0, 1, 0, A::Live},
		{"quality_preset", "video", K::Choice, 0, 4, 2, A::Live}, {"render_scale", "video", K::Float, 0.5, 1.0, 1.0, A::Live}, {"shadows", "video", K::Choice, 0, 3, 2, A::Live}, {"foliage", "video", K::Choice, 0, 3, 2, A::Live}, {"effects", "video", K::Choice, 0, 3, 2, A::Live},
		{"motion_blur", "video", K::Bool, 0, 1, 0, A::Live}, {"fov", "video", K::Float, 80, 110, 90, A::Live}, {"brightness", "video", K::Float, 0.5, 1.5, 1.0, A::Live}, {"upscaler", "video", K::Choice, 0, 4, 0, A::OnApply},
		{"vol_master", "audio", K::Float, 0, 1, 1, A::Live}, {"vol_music", "audio", K::Float, 0, 1, 0.6, A::Live}, {"vol_effects", "audio", K::Float, 0, 1, 1, A::Live}, {"vol_dialogue", "audio", K::Float, 0, 1, 1, A::Live}, {"vol_ui", "audio", K::Float, 0, 1, 0.8, A::Live},
		{"mute_unfocused", "audio", K::Bool, 0, 1, 1, A::Live}, {"output_device", "audio", K::Int, 0, 15, 0, A::OnApply}, {"match_music", "audio", K::Bool, 0, 1, 1, A::Live},
		{"look_sens", "controls", K::Float, 0.1, 5, 1, A::Live}, {"ads_sens", "controls", K::Float, 0.1, 5, 0.7, A::Live}, {"invert_y", "controls", K::Bool, 0, 1, 0, A::Live}, {"sprint_mode", "controls", K::Choice, 0, 1, 0, A::Live}, {"crouch_mode", "controls", K::Choice, 0, 1, 0, A::Live}, {"aim_mode", "controls", K::Choice, 0, 1, 0, A::Live},
		{"stick_deadzone", "controls", K::Float, 0, 0.5, 0.15, A::Live}, {"vibration", "controls", K::Float, 0, 1, 1, A::Live},
		{"touch_sens", "touch", K::Float, 0.1, 5, 1, A::Live}, {"left_handed", "touch", K::Bool, 0, 1, 0, A::Live}, {"touch_opacity", "touch", K::Float, 0.2, 1, 0.8, A::Live},
		{"auto_pickup", "gameplay", K::Bool, 0, 1, 1, A::Live}, {"crosshair_style", "gameplay", K::Choice, 0, 4, 0, A::Live}, {"crosshair_color", "gameplay", K::Choice, 0, 7, 0, A::Live}, {"hud_scale", "gameplay", K::Float, 0.7, 1.4, 1, A::Live}, {"net_stats", "gameplay", K::Bool, 0, 1, 0, A::Live},
		{"text_scale", "accessibility", K::Float, 1.0, 2.0, 1.0, A::Live}, {"colorblind", "accessibility", K::Choice, 0, 3, 0, A::Live}, {"high_contrast", "accessibility", K::Bool, 0, 1, 0, A::Live}, {"reduce_motion", "accessibility", K::Bool, 0, 1, 0, A::Live}, {"reduce_flash", "accessibility", K::Bool, 0, 1, 0, A::Live},
		{"subtitles", "accessibility", K::Bool, 0, 1, 0, A::Live}, {"subtitle_size", "accessibility", K::Float, 1.0, 2.0, 1.0, A::Live}, {"subtitle_background", "accessibility", K::Float, 0, 1, 0.6, A::Live}, {"sound_indicators", "accessibility", K::Bool, 0, 1, 0, A::Live}, {"narration", "accessibility", K::Bool, 0, 1, 0, A::Live},
	};
	return D;
}
inline const FSettingDef* FindSetting(const std::string& Id) { for (const FSettingDef& D : SettingDefs()) if (Id == D.Id) return &D; return nullptr; }
/** Any number becomes a legal value for that setting: not-a-number gives the default, bools and choices snap to whole numbers, floats clamp. */
inline double ClampSetting(const FSettingDef& D, double V)
{
	if (std::isnan(V)) return D.Default;
	V = std::min(D.Max, std::max(D.Min, V));
	if (D.Kind == ESettingKind::Bool) return V >= 0.5 ? 1 : 0;
	if (D.Kind == ESettingKind::Int || D.Kind == ESettingKind::Choice) return std::floor(V + 0.5);
	return V;
}
inline std::string SettingsToText(const std::map<std::string, double>& V)
{
	std::ostringstream O; O << "v2"; for (const auto& P : V) O << ";" << P.first << "=" << P.second; return O.str();
}
class FSettings
{
public:
	FSettings() { ResetAll(); }
	double Get(const std::string& Id) const { auto I = Values.find(Id); return I == Values.end() ? 0 : I->second; }
	bool GetBool(const std::string& Id) const { return Get(Id) >= 0.5; }
	/** Returns the value actually stored. Unknown ids are refused (returns NaN). */
	double Set(const std::string& Id, double V) { const FSettingDef* D = FindSetting(Id); if (!D) return std::nan(""); Values[Id] = ClampSetting(*D, V); return Values[Id]; }
	void ResetAll() { for (const FSettingDef& D : SettingDefs()) Values[D.Id] = D.Default; Saved = Values; }
	void ResetTab(const std::string& Tab) { for (const FSettingDef& D : SettingDefs()) if (Tab == D.Tab) Values[D.Id] = D.Default; }
	bool IsDefault(const std::string& Tab) const { for (const FSettingDef& D : SettingDefs()) if (Tab == D.Tab && Values.at(D.Id) != D.Default) return false; return true; }
	/** Unapplied changes: ask before leaving the screen. */
	bool Dirty() const { return Values != Saved; }
	std::vector<std::string> ChangedIds() const { std::vector<std::string> R; for (const auto& P : Values) if (Saved.at(P.first) != P.second) R.push_back(P.first); return R; }
	void MarkSaved() { Saved = Values; }
	void DiscardChanges() { Values = Saved; }
	std::string Serialize() const { return SettingsToText(Values); }
	/** Reads saved text. Accepts v1 (the old "sens" name) and v2; unknown or damaged entries are ignored; bad numbers are clamped. Returns how many entries were used. */
	int Load(const std::string& Text)
	{
		ResetAll(); std::stringstream S(Text); std::string Part; int Used = 0; bool V1 = false; std::getline(S, Part, ';'); if (Part == "v1") V1 = true; else if (Part != "v2") return 0;
		while (std::getline(S, Part, ';')) { const size_t E = Part.find('='); if (E == std::string::npos) continue; std::string Id = Part.substr(0, E); if (V1 && Id == "sens") Id = "look_sens"; char* End = nullptr; const std::string Num = Part.substr(E + 1); const double V = std::strtod(Num.c_str(), &End); if (End == Num.c_str() || *End != 0) continue; { const double R = Set(Id, V); if (R == R) ++Used; } }
		Saved = Values; return Used;
	}
private:
	std::map<std::string, double> Values, Saved;
};
/** Display changes (resolution, window mode) revert after 15 seconds unless the player confirms. */
struct FDisplayRevert
{
	bool bActive = false; double Deadline = 0; std::map<std::string, double> Old;
	void Begin(const FSettings& S, const std::vector<std::string>& Ids, double Now, double Seconds = 15) { Old.clear(); for (const std::string& I : Ids) Old[I] = S.Get(I); Deadline = Now + Seconds; bActive = true; }   // call BEFORE changing the values
	void Confirm() { bActive = false; Old.clear(); }
	double Remaining(double Now) const { return bActive ? std::max(0.0, Deadline - Now) : 0; }
	/** True when the old values were restored. */
	bool Tick(FSettings& S, double Now) { if (!bActive || Now < Deadline) return false; for (const auto& P : Old) S.Set(P.first, P.second); bActive = false; Old.clear(); return true; }
};
// ----- key bindings
struct FKeyBind { std::string Context, Action, Key; };
class FKeyBindings
{
public:
	/** Binds a key. Returns the action that already uses it in the same context (and leaves the old binding alone), or an empty string when it worked. */
	std::string Bind(const std::string& Context, const std::string& Action, const std::string& Key, bool bSwap = false)
	{
		for (FKeyBind& B : All) if (B.Context == Context && B.Key == Key && B.Action != Action && !Shares(B.Action, Action)) { if (!bSwap) return B.Action; B.Key = Find(Context, Action); }
		for (FKeyBind& B : All) if (B.Context == Context && B.Action == Action) { B.Key = Key; return ""; }
		All.push_back({Context, Action, Key}); return "";
	}
	std::string Find(const std::string& Context, const std::string& Action) const { for (const FKeyBind& B : All) if (B.Context == Context && B.Action == Action) return B.Key; return ""; }
	std::vector<std::string> Conflicts() const { std::vector<std::string> R; for (size_t I = 0; I < All.size(); ++I) for (size_t J = I + 1; J < All.size(); ++J) if (All[I].Context == All[J].Context && All[I].Key == All[J].Key && !All[I].Key.empty() && !Shares(All[I].Action, All[J].Action)) R.push_back(All[I].Context + ":" + All[I].Key); return R; }
	void Unbind(const std::string& Context, const std::string& Action) { for (FKeyBind& B : All) if (B.Context == Context && B.Action == Action) B.Key.clear(); }
private:
	// Actions that may share one key because only one of them applies at a time (interact and revive work on different targets).
	static bool Shares(const std::string& A, const std::string& B) { static const std::set<std::pair<std::string, std::string>> S = {{"interact", "revive"}, {"revive", "interact"}}; return S.count({A, B}) > 0; }
	std::vector<FKeyBind> All;
};
// ----- accessibility maths
inline double Channel(int V) { const double C = V / 255.0; return C <= 0.03928 ? C / 12.92 : std::pow((C + 0.055) / 1.055, 2.4); }
inline double Luminance(uint32_t Rgb) { return 0.2126 * Channel((Rgb >> 16) & 255) + 0.7152 * Channel((Rgb >> 8) & 255) + 0.0722 * Channel(Rgb & 255); }
/** WCAG contrast ratio, 1 to 21. Body text needs 4.5. */
inline double ContrastRatio(uint32_t A, uint32_t B) { const double X = Luminance(A), Y = Luminance(B); return (std::max(X, Y) + 0.05) / (std::min(X, Y) + 0.05); }
constexpr double MinTouchTargetDp = 48;
inline bool TouchTargetOk(double WidthDp, double HeightDp) { return WidthDp >= MinTouchTargetDp && HeightDp >= MinTouchTargetDp; }
/** Text that may grow: translations run up to 40% longer, and the text size setting can double it. */
inline bool FitsAfterGrowth(double TextWidthDp, double CapacityDp, double TextScale = 1.0, double Translation = 1.4) { return TextWidthDp * TextScale * Translation <= CapacityDp; }
}
