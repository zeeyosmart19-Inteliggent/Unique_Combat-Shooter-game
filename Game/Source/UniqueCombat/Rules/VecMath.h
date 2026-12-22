// UNIQUE COMBAT. Small vector maths for the engine-free rules.
#pragma once
#include <algorithm>
#include <cmath>
namespace UCRules {
struct FVec3 { double X = 0, Y = 0, Z = 0; };
inline FVec3 operator+(const FVec3& A, const FVec3& B) { return {A.X + B.X, A.Y + B.Y, A.Z + B.Z}; }
inline FVec3 operator-(const FVec3& A, const FVec3& B) { return {A.X - B.X, A.Y - B.Y, A.Z - B.Z}; }
inline FVec3 operator*(const FVec3& A, double S) { return {A.X * S, A.Y * S, A.Z * S}; }
inline double Dot(const FVec3& A, const FVec3& B) { return A.X * B.X + A.Y * B.Y + A.Z * B.Z; }
inline FVec3 Cross(const FVec3& A, const FVec3& B) { return {A.Y * B.Z - A.Z * B.Y, A.Z * B.X - A.X * B.Z, A.X * B.Y - A.Y * B.X}; }
inline double Length(const FVec3& A) { return std::sqrt(Dot(A, A)); }
inline FVec3 Normal(const FVec3& A) { const double L = Length(A); return L > 1e-9 ? A * (1 / L) : FVec3{1, 0, 0}; }
}
