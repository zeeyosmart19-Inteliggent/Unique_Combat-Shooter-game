// UNIQUE COMBAT - Engine-free face and body choices: one byte per value, the same limits on client, game server and backend.
// The byte layout is saved in player profiles. Only add at the end and raise Version.
#pragma once
#include <algorithm>
#include <array>
#include <cstdint>
#include <string>
#include <vector>
namespace UCRules {
struct FFaceSlider { const char* Morph; const char* Group; float Min, Max; };   // Min and Max are the artist-approved safe range, inside -1..1
inline constexpr int NumFaceSliders = 24;
/** Order is fixed by Docs/art/skeleton_spec.md. */
inline const std::array<FFaceSlider, NumFaceSliders>& FaceSliders()
{
	static const std::array<FFaceSlider, NumFaceSliders> S = {{
		{"jaw_width", "jaw", -1, 1}, {"jaw_length", "jaw", -0.8f, 0.8f}, {"chin_height", "jaw", -0.8f, 0.8f}, {"cheek_fullness", "cheeks", -1, 1},
		{"nose_width", "nose", -0.9f, 1}, {"nose_length", "nose", -0.8f, 0.9f}, {"nose_bridge", "nose", -1, 1}, {"eye_size", "eyes", -0.6f, 0.6f},
		{"eye_spacing", "eyes", -0.6f, 0.6f}, {"eye_tilt", "eyes", -0.8f, 0.8f}, {"brow_height", "brows", -0.8f, 0.8f}, {"brow_angle", "brows", -0.8f, 0.8f},
		{"lip_fullness", "mouth", -0.9f, 1}, {"mouth_width", "mouth", -0.8f, 0.8f}, {"ear_size", "ears", -0.8f, 0.8f}, {"ear_angle", "ears", -0.6f, 1},
		{"chin_width", "jaw", -0.9f, 0.9f}, {"cheekbone_height", "cheeks", -1, 1}, {"brow_thickness", "brows", -1, 1}, {"lip_upper", "mouth", -0.8f, 0.8f},
		{"lip_lower", "mouth", -0.8f, 0.8f}, {"eye_depth", "eyes", -0.7f, 0.7f}, {"nose_tip", "nose", -0.8f, 0.8f}, {"jaw_angle", "jaw", -0.9f, 0.9f}}};
	return S;
}
/** The choices after the sliders. Count is the number of options; 0 means the whole byte is a gradient. */
enum class ELook : uint8_t { SkinTone, EyeColor, HairStyle, HairColor, FacialHair, Scar, Tattoo, Body, Count };
struct FLookRange { const char* Name; int Count; };
inline const FLookRange& LookRange(ELook L)
{
	static const FLookRange R[] = {{"skin_tone", 0}, {"eye_color", 12}, {"hair_style", 10}, {"hair_color", 16}, {"facial_hair", 6}, {"scar", 6}, {"tattoo", 8}, {"body", 2}};
	return R[std::min<int>(static_cast<int>(L), static_cast<int>(ELook::Count) - 1)];
}
struct FAppearance
{
	static constexpr uint8_t Version = 1;
	static constexpr int NumBytes = 1 + NumFaceSliders + static_cast<int>(ELook::Count);
	std::array<uint8_t, NumFaceSliders> Face{};
	std::array<uint8_t, static_cast<int>(ELook::Count)> Look{};
	FAppearance() { Face.fill(128); Look[0] = 128; }
	uint8_t& operator[](ELook L) { return Look[static_cast<int>(L)]; }
	uint8_t operator[](ELook L) const { return Look[static_cast<int>(L)]; }
	bool operator==(const FAppearance& O) const { return Face == O.Face && Look == O.Look; }
};
/** 128 is exactly neutral, so a default face has no morphs at all. */
inline float ByteToMorph(uint8_t B) { return std::max(-1.f, (static_cast<int>(B) - 128) / 127.f); }
inline uint8_t MorphToByte(float V) { return static_cast<uint8_t>(std::clamp(static_cast<int>(128.5f + std::clamp(V != V ? 0.f : V, -1.f, 1.f) * 127.f), 1, 255)); }
/** Limits every value to what the sliders allow. Never fails: the result is always safe to show. */
inline FAppearance Sanitise(FAppearance A)
{
	for (int i = 0; i < NumFaceSliders; ++i) A.Face[i] = std::clamp(A.Face[i], MorphToByte(FaceSliders()[i].Min), MorphToByte(FaceSliders()[i].Max));
	for (int i = 0; i < static_cast<int>(ELook::Count); ++i) { const int N = LookRange(static_cast<ELook>(i)).Count; if (N > 0 && A.Look[i] >= N) A.Look[i] = 0; }
	return A;
}
/** Two hex digits per byte, version first: how profiles store it. */
inline std::string ToHex(const FAppearance& A)
{
	static const char* D = "0123456789abcdef"; std::string S;
	const auto Put = [&S](uint8_t B) { S += D[B >> 4]; S += D[B & 15]; };
	Put(FAppearance::Version); for (const uint8_t B : A.Face) Put(B); for (const uint8_t B : A.Look) Put(B); return S;
}
/** False for anything that is not exactly one well-formed, in-range appearance. */
inline bool FromHex(const std::string& S, FAppearance& Out)
{
	if (S.size() != FAppearance::NumBytes * 2) return false;
	const auto Digit = [](char C) { return C >= '0' && C <= '9' ? C - '0' : C >= 'a' && C <= 'f' ? C - 'a' + 10 : -1; };
	std::array<uint8_t, FAppearance::NumBytes> B{};
	for (std::size_t i = 0; i < B.size(); ++i) { const int H = Digit(S[i * 2]), L = Digit(S[i * 2 + 1]); if (H < 0 || L < 0) return false; B[i] = static_cast<uint8_t>(H << 4 | L); }
	if (B[0] != FAppearance::Version) return false;
	FAppearance A; std::copy_n(B.begin() + 1, A.Face.size(), A.Face.begin()); std::copy_n(B.begin() + 1 + NumFaceSliders, A.Look.size(), A.Look.begin());
	if (!(Sanitise(A) == A)) return false;
	Out = A; return true;
}
/** Small repeatable random source, so a seed always gives the same face. */
struct FLookRandom { uint32_t S; explicit FLookRandom(uint32_t Seed) : S(Seed * 2654435761u + 1u) {} uint32_t Next() { S ^= S << 13; S ^= S >> 17; S ^= S << 5; return S; } float Unit() { return (Next() & 0xFFFFFF) / 16777216.f; } };
/** Stays near the middle of each range (average of two draws), because extremes on every slider at once look broken. */
inline FAppearance RandomAppearance(uint32_t Seed)
{
	FLookRandom R(Seed); FAppearance A;
	for (int i = 0; i < NumFaceSliders; ++i) { const FFaceSlider& S = FaceSliders()[i]; A.Face[i] = MorphToByte(S.Min + (S.Max - S.Min) * (R.Unit() + R.Unit()) * 0.5f); }
	for (int i = 0; i < static_cast<int>(ELook::Count); ++i) { const int N = LookRange(static_cast<ELook>(i)).Count; A.Look[i] = static_cast<uint8_t>(N > 0 ? R.Next() % N : R.Next() % 256); }
	if (R.Unit() < 0.7f) A[ELook::Scar] = 0;
	if (R.Unit() < 0.7f) A[ELook::Tattoo] = 0;
	return Sanitise(A);
}
/** Twelve starting points. Values are percent of each slider, in slider order; looks are in ELook order. */
inline const std::vector<FAppearance>& AppearancePresets()
{
	static const std::vector<FAppearance> P = [] {
		struct FRow { signed char F[NumFaceSliders]; uint8_t L[static_cast<int>(ELook::Count)]; };
		static const FRow Rows[12] = {
			{{0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0}, {60, 2, 0, 3, 0, 0, 0, 0}},
			{{35, 10, 15, -20, 20, 10, 25, -10, 5, 0, -15, 10, -20, 15, 10, 0, 30, 10, 35, -10, -10, 20, 5, 30}, {110, 1, 1, 1, 2, 0, 0, 0}},
			{{-30, -10, 0, 25, -20, -15, -10, 25, 0, 20, 20, 15, 35, 0, -20, 0, -25, 30, -20, 20, 20, -10, 15, -20}, {190, 4, 4, 0, 0, 0, 0, 1}},
			{{20, 25, 30, -40, 5, 30, 40, -20, -10, -10, -25, -15, -30, 10, 20, 15, 15, 25, 20, -20, -15, 35, -10, 25}, {30, 7, 2, 9, 4, 2, 0, 0}},
			{{-15, -20, -10, 40, 30, -20, -30, 15, 15, 10, 10, 0, 45, 20, 0, 10, -10, -10, 10, 30, 35, -15, 20, -10}, {225, 0, 6, 0, 0, 0, 3, 1}},
			{{45, 5, 10, 10, 35, 0, 10, -15, 10, -20, -30, 25, 10, 25, 25, 20, 40, -15, 45, 0, 5, 15, -5, 45}, {160, 3, 3, 2, 5, 1, 0, 0}},
			{{-40, 10, 10, -15, -30, 15, 20, 30, -5, 30, 30, 20, 15, -15, -10, -10, -30, 40, -10, 10, 10, 0, 25, -30}, {85, 5, 5, 6, 0, 0, 0, 1}},
			{{10, 30, 35, -30, -10, 35, 30, 0, -15, 5, 0, -20, -15, -10, 15, 25, 0, 20, 0, -10, -20, 25, -20, 10}, {45, 8, 7, 12, 1, 0, 5, 0}},
			{{0, -15, -20, 35, 15, -10, -20, 20, 20, -15, 15, -10, 25, 10, 5, 5, 10, -5, 25, 15, 20, -20, 10, 0}, {205, 2, 8, 1, 0, 3, 0, 1}},
			{{25, 0, 5, 0, 40, 5, 0, -5, 0, 0, -10, 0, 30, 30, 30, 10, 20, 0, 30, 20, 15, 5, 0, 20}, {240, 0, 9, 0, 3, 0, 1, 0}},
			{{-20, 20, 20, -25, -15, 20, 15, 10, -20, 25, 25, 30, 0, -20, -15, 0, -15, 35, -25, 0, -5, 10, 10, -15}, {130, 6, 1, 14, 0, 4, 2, 1}},
			{{30, -10, -15, 20, 10, -25, -15, 5, 25, 15, 5, 10, 20, 5, -5, 30, 25, 5, 15, 10, 10, -5, 30, 15}, {70, 9, 2, 4, 2, 0, 0, 0}}};
		std::vector<FAppearance> Out;
		for (const FRow& R : Rows) { FAppearance A; for (int i = 0; i < NumFaceSliders; ++i) A.Face[i] = MorphToByte(R.F[i] / 100.f); for (std::size_t i = 0; i < A.Look.size(); ++i) A.Look[i] = R.L[i]; Out.push_back(Sanitise(A)); }
		return Out;
	}();
	return P;
}
/** Undo and redo for the creator screen. Dragging a slider is one step: call Commit when the drag ends. */
class FAppearanceHistory
{
public:
	explicit FAppearanceHistory(const FAppearance& Start = {}) : Steps{Start} {}
	const FAppearance& Current() const { return Steps[At]; }
	void Commit(const FAppearance& A) { if (A == Steps[At]) return; Steps.resize(At + 1); Steps.push_back(A); if (Steps.size() > Max) Steps.erase(Steps.begin()); At = Steps.size() - 1; }
	bool CanUndo() const { return At > 0; }
	bool CanRedo() const { return At + 1 < Steps.size(); }
	const FAppearance& Undo() { if (CanUndo()) --At; return Steps[At]; }
	const FAppearance& Redo() { if (CanRedo()) ++At; return Steps[At]; }
private:
	static constexpr std::size_t Max = 64;
	std::vector<FAppearance> Steps;
	std::size_t At = 0;
};

// ---- Outfits ----
/** Body parts an item can hide. Same bits as EUCBodyRegion. */
enum : int { RegionTorso = 1, RegionLegs = 2, RegionFeet = 4, RegionHands = 8, RegionHair = 16, RegionHead = 32 };
/** Union over all worn items. A part is drawn only when nothing hides it, so skin never pokes through cloth. */
inline int MergeHidden(const std::vector<int>& Worn) { int M = 0; for (const int W : Worn) M |= W; return M & 63; }
enum class EOutfitDetail : uint8_t { Full, NoMorphs, Merged };
/** How much of a character to build at a distance. Band widths overlap by 10% so nobody flickers at a border. */
inline EOutfitDetail OutfitDetail(float DistanceCm, EOutfitDetail Now, float FaceCm = 2500, float MergeCm = 4500)
{
	const float F = FaceCm * (Now >= EOutfitDetail::NoMorphs ? 0.9f : 1.f), M = MergeCm * (Now == EOutfitDetail::Merged ? 0.9f : 1.f);
	return DistanceCm > M ? EOutfitDetail::Merged : DistanceCm > F ? EOutfitDetail::NoMorphs : EOutfitDetail::Full;
}
/** Cloth simulation by quality level: 0 low, 1 medium, 2 high, 3 epic. Full cloth only up close on High and above. */
inline bool UseCloth(int Quality, EOutfitDetail Detail, bool bMobile) { return !bMobile && Quality >= 2 && Detail == EOutfitDetail::Full; }
}
