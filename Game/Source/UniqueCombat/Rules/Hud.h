// UNIQUE COMBAT - Phase 16.7. HUD layout solver: where every element sits on any screen shape, with a check that nothing overlaps or leaves the safe area.
// AUTHORITY ROLE: CLIENT only. Sizes are in dp (density-independent pixels) at HUD scale 1.
#pragma once
#include <algorithm>
#include <cmath>
#include <string>
#include <vector>
namespace UCRules {
struct FRectDp { double X = 0, Y = 0, W = 0, H = 0; };
inline bool Overlaps(const FRectDp& A, const FRectDp& B, double Gap = 0) { return A.X < B.X + B.W + Gap && B.X < A.X + A.W + Gap && A.Y < B.Y + B.H + Gap && B.Y < A.Y + A.H + Gap; }
enum class EHudAnchor : uint8_t { TopLeft, TopCenter, TopRight, BottomLeft, BottomCenter, BottomRight, CenterRight };
struct FHudElement { const char* Id; EHudAnchor Anchor; double W, H, OffX, OffY; bool bCompactCanShrink; };
struct FHudPlaced { std::string Id; FRectDp Rect; };
struct FScreenDp { double Width, Height, SafeLeft = 0, SafeRight = 0, SafeTop = 0, SafeBottom = 0; };
/** A phone is any screen under 500 dp tall: it gets the compact set. */
inline bool IsCompact(const FScreenDp& S) { return S.Height < 500; }
inline std::vector<FHudElement> HudElements(bool bCompact)
{
	if (bCompact) return {
		{"team_status", EHudAnchor::TopLeft, 150, 72, 0, 0, true}, {"compass", EHudAnchor::TopCenter, 240, 20, 0, 0, true}, {"storm_warning", EHudAnchor::TopCenter, 220, 28, 0, 24, true},
		{"minimap", EHudAnchor::TopRight, 96, 96, 0, 0, true}, {"zone_timer", EHudAnchor::TopRight, 96, 22, 0, 98, true}, {"alive_kills", EHudAnchor::TopRight, 96, 22, 0, 122, true},
		{"kill_feed", EHudAnchor::BottomLeft, 170, 70, 0, 52, true}, {"health_shield", EHudAnchor::BottomLeft, 170, 40, 0, 0, true},
		{"prompts", EHudAnchor::BottomCenter, 190, 36, 0, 54, true}, {"ammo", EHudAnchor::BottomCenter, 130, 44, 0, 0, true},
		{"pickup_toasts", EHudAnchor::CenterRight, 120, 70, 0, 20, true}, {"hotbar_materials", EHudAnchor::BottomRight, 190, 44, 0, 0, true}, {"build_palette", EHudAnchor::BottomRight, 190, 44, 0, 48, true}};
	return {
		{"team_status", EHudAnchor::TopLeft, 220, 120, 0, 0, true}, {"compass", EHudAnchor::TopCenter, 360, 28, 0, 0, true}, {"storm_warning", EHudAnchor::TopCenter, 320, 40, 0, 34, true},
		{"minimap", EHudAnchor::TopRight, 180, 180, 0, 0, true}, {"zone_timer", EHudAnchor::TopRight, 180, 36, 0, 184, true}, {"alive_kills", EHudAnchor::TopRight, 180, 32, 0, 224, true},
		{"kill_feed", EHudAnchor::BottomLeft, 260, 120, 0, 76, true}, {"health_shield", EHudAnchor::BottomLeft, 260, 56, 0, 0, true},
		{"prompts", EHudAnchor::BottomCenter, 300, 48, 0, 78, true}, {"ammo", EHudAnchor::BottomCenter, 200, 64, 0, 0, true},
		{"pickup_toasts", EHudAnchor::CenterRight, 220, 120, 0, 40, true}, {"hotbar_materials", EHudAnchor::BottomRight, 340, 70, 0, 0, true}, {"build_palette", EHudAnchor::BottomRight, 340, 60, 0, 74, true}};
}
/** Places every element. Scale multiplies sizes and offsets; margin keeps a gap from the safe edge. */
inline std::vector<FHudPlaced> LayoutHud(const FScreenDp& S, double Scale, double Margin = 8)
{
	std::vector<FHudPlaced> Out; const double L = S.SafeLeft + Margin * Scale, R = S.Width - S.SafeRight - Margin * Scale, T = S.SafeTop + Margin * Scale, B = S.Height - S.SafeBottom - Margin * Scale;
	for (const FHudElement& E : HudElements(IsCompact(S)))
	{
		const double W = E.W * Scale, H = E.H * Scale, OX = E.OffX * Scale, OY = E.OffY * Scale; FRectDp Rc{0, 0, W, H};
		switch (E.Anchor)
		{
		case EHudAnchor::TopLeft: Rc.X = L + OX; Rc.Y = T + OY; break;
		case EHudAnchor::TopCenter: Rc.X = (L + R) / 2 - W / 2 + OX; Rc.Y = T + OY; break;
		case EHudAnchor::TopRight: Rc.X = R - W - OX; Rc.Y = T + OY; break;
		case EHudAnchor::BottomLeft: Rc.X = L + OX; Rc.Y = B - H - OY; break;
		case EHudAnchor::BottomCenter: Rc.X = (L + R) / 2 - W / 2 + OX; Rc.Y = B - H - OY; break;
		case EHudAnchor::BottomRight: Rc.X = R - W - OX; Rc.Y = B - H - OY; break;
		case EHudAnchor::CenterRight: Rc.X = R - W - OX; Rc.Y = (T + B) / 2 - H / 2 + OY; break;
		}
		Out.push_back({E.Id, Rc});
	}
	return Out;
}
/** Problems found in a layout: elements that overlap or leave the safe area. Empty means fine. */
inline std::vector<std::string> HudProblems(const FScreenDp& S, const std::vector<FHudPlaced>& P)
{
	std::vector<std::string> R; const FRectDp Safe{S.SafeLeft, S.SafeTop, S.Width - S.SafeLeft - S.SafeRight, S.Height - S.SafeTop - S.SafeBottom};
	for (size_t I = 0; I < P.size(); ++I)
	{
		const FRectDp& A = P[I].Rect; if (A.X < Safe.X - 0.01 || A.Y < Safe.Y - 0.01 || A.X + A.W > Safe.X + Safe.W + 0.01 || A.Y + A.H > Safe.Y + Safe.H + 0.01) R.push_back(P[I].Id + " outside");
		for (size_t J = I + 1; J < P.size(); ++J) if (Overlaps(A, P[J].Rect)) R.push_back(P[I].Id + " overlaps " + P[J].Id);
	}
	return R;
}
/** The largest HUD scale (up to 1.4) that still fits this screen. The settings slider stops here, so a player can never pick a broken layout. */
inline double MaxHudScale(const FScreenDp& S)
{
	double Lo = 0.7, Hi = 1.4; if (!HudProblems(S, LayoutHud(S, Hi)).empty()) { for (int I = 0; I < 20; ++I) { const double Mid = (Lo + Hi) / 2; if (HudProblems(S, LayoutHud(S, Mid)).empty()) Lo = Mid; else Hi = Mid; } return Lo; } return Hi;
}
}
