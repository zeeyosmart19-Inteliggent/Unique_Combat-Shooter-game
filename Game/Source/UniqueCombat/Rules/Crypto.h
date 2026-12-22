// UNIQUE COMBAT - Phases 09, 13, 14. Engine-free SHA-256, HMAC-SHA256 and a small seeded random generator.
// AUTHORITY ROLE: SERVER signs and verifies. Clients never hold the HMAC key. Unreal builds use FSHA1/FSHA256 from the engine for the same bytes if preferred; this header makes the rules testable without it.
#pragma once
#include <array>
#include <cstdint>
#include <string>
namespace UCRules {
using FDigest = std::array<uint8_t, 32>;
inline FDigest Sha256(const std::string& In)
{
	static const uint32_t K[64] = {0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2};
	uint32_t H[8] = {0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19};
	std::string M = In; const uint64_t Bits = (uint64_t)In.size() * 8; M.push_back((char)0x80);
	while (M.size() % 64 != 56) M.push_back(0);
	for (int i = 7; i >= 0; --i) M.push_back((char)(Bits >> (i * 8)));
	const auto R = [](uint32_t x, int n) { return (x >> n) | (x << (32 - n)); };
	for (size_t o = 0; o < M.size(); o += 64)
	{
		uint32_t W[64];
		for (int i = 0; i < 16; ++i) W[i] = ((uint32_t)(uint8_t)M[o + i * 4] << 24) | ((uint32_t)(uint8_t)M[o + i * 4 + 1] << 16) | ((uint32_t)(uint8_t)M[o + i * 4 + 2] << 8) | (uint8_t)M[o + i * 4 + 3];
		for (int i = 16; i < 64; ++i) W[i] = W[i - 16] + (R(W[i - 15], 7) ^ R(W[i - 15], 18) ^ (W[i - 15] >> 3)) + W[i - 7] + (R(W[i - 2], 17) ^ R(W[i - 2], 19) ^ (W[i - 2] >> 10));
		uint32_t a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
		for (int i = 0; i < 64; ++i)
		{
			const uint32_t T1 = h + (R(e, 6) ^ R(e, 11) ^ R(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i], T2 = (R(a, 2) ^ R(a, 13) ^ R(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
			h = g; g = f; f = e; e = d + T1; d = c; c = b; b = a; a = T1 + T2;
		}
		H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
	}
	FDigest Out{}; for (int i = 0; i < 8; ++i) for (int j = 0; j < 4; ++j) Out[i * 4 + j] = (uint8_t)(H[i] >> (24 - 8 * j));
	return Out;
}
inline std::string Raw(const FDigest& D) { return std::string(D.begin(), D.end()); }
inline std::string Hex(const FDigest& D) { static const char* X = "0123456789abcdef"; std::string S; for (uint8_t b : D) { S.push_back(X[b >> 4]); S.push_back(X[b & 15]); } return S; }
inline FDigest HmacSha256(std::string Key, const std::string& Msg)
{
	if (Key.size() > 64) Key = Raw(Sha256(Key));
	Key.resize(64, 0); std::string I(64, 0), O(64, 0);
	for (int i = 0; i < 64; ++i) { I[i] = Key[i] ^ 0x36; O[i] = Key[i] ^ 0x5c; }
	return Sha256(O + Raw(Sha256(I + Msg)));
}
/** Constant-time comparison of two hex or raw strings. */
inline bool SameSecret(const std::string& A, const std::string& B) { uint8_t D = A.size() != B.size(); for (size_t i = 0; i < A.size() && i < B.size(); ++i) D |= (uint8_t)(A[i] ^ B[i]); return D == 0; }
/** Deterministic generator (splitmix64): the same seed gives the same loot and zone on every platform. */
struct FSeedRng
{
	uint64_t S;
	explicit FSeedRng(uint64_t Seed = 1) : S(Seed) {}
	uint64_t Next() { uint64_t Z = (S += 0x9e3779b97f4a7c15ULL); Z = (Z ^ (Z >> 30)) * 0xbf58476d1ce4e5b9ULL; Z = (Z ^ (Z >> 27)) * 0x94d049bb133111ebULL; return Z ^ (Z >> 31); }
	double Unit() { return (Next() >> 11) * (1.0 / 9007199254740992.0); }
	int32_t Range(int32_t Lo, int32_t Hi) { return Hi <= Lo ? Lo : Lo + (int32_t)(Next() % (uint64_t)(Hi - Lo + 1)); }
	double Between(double Lo, double Hi) { return Lo + (Hi - Lo) * Unit(); }
};
}
