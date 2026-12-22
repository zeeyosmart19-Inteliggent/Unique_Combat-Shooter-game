#include "Camera/UCCameraManager.h"
#include "Character/UCCharacter.h"
#include "Core/UCSettings.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Rules/Camera.h"

void AUCCameraManager::PlayKillcam(std::vector<UCRules::FViewFrame>&& Frames) { Replay = MoveTemp(Frames); ReplayStart = GetWorld()->GetTimeSeconds(); }
void AUCCameraManager::UpdateViewTarget(FTViewTarget& VT, float Dt)
{
	Super::UpdateViewTarget(VT, Dt);
	FMinimalViewInfo& V = VT.POV;
	if (!Replay.empty())
	{
		const double T = GetWorld()->GetTimeSeconds() - ReplayStart;
		if (T > Replay.front().Age + 0.3) Replay.clear();
		else { const UCRules::FViewFrame F = UCRules::PlayView(Replay, T); V.Location = FVector(F.Eye.X, F.Eye.Y, F.Eye.Z) - FRotator(0, F.Yaw, 0).Vector() * 40.0 + FVector(0, 0, 15); V.Rotation = FRotator(F.Pitch, F.Yaw, 0); return; }
	}
	const APawn* T = Cast<APawn>(VT.Target);
	if (!PCOwner || PCOwner->GetPawn() || !T || T == PCOwner->GetSpectatorPawn()) { bFreeSet = false; return; }
	const FRotator Look = PCOwner->GetControlRotation();
	const FVector Head = T->GetActorLocation() + FVector(0, 0, 55);
	V.FOV = UCRules::ClampFov(UUCSettings::Get()->FieldOfView);
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCSpectate), false, T);
	if (Mode != UCRules::ESpectate::Free) bFreeSet = false;
	switch (Mode)
	{
	case UCRules::ESpectate::FirstPerson: V.Location = T->GetPawnViewLocation() + T->GetActorForwardVector() * 18.0; V.Rotation = T->GetBaseAimRotation(); break;   // a light version: the weapon is the one other players see
	case UCRules::ESpectate::Overhead: V.Location = T->GetActorLocation() + FVector(-600, 0, 2200); V.Rotation = FRotator(-72, 0, 0); break;
	case UCRules::ESpectate::Free:
	{
		if (!bFreeSet) { bFreeSet = true; FreeAt = Head - Look.Vector() * 400.0; }
		const auto Axis = [this](const FKey& Plus, const FKey& Minus) { return (PCOwner->IsInputKeyDown(Plus) ? 1.0 : 0.0) - (PCOwner->IsInputKeyDown(Minus) ? 1.0 : 0.0); };   // an admin tool, so plain keys are enough
		FreeAt += (Look.Vector() * Axis(EKeys::W, EKeys::S) + FRotationMatrix(Look).GetUnitAxis(EAxis::Y) * Axis(EKeys::D, EKeys::A) + FVector::UpVector * Axis(EKeys::SpaceBar, EKeys::LeftControl)).GetClampedToMaxSize(1.0) * (PCOwner->IsInputKeyDown(EKeys::LeftShift) ? 6000.0 : 2000.0) * Dt;
		V.Location = FreeAt; V.Rotation = Look; break;
	}
	default:
	{
		FHitResult H; const FVector Want = Head - Look.Vector() * 320.0;
		V.Location = GetWorld()->SweepSingleByChannel(H, Head, Want, FQuat::Identity, ECC_Camera, FCollisionShape::MakeSphere(12.f), Q) ? H.Location : Want; V.Rotation = Look; break;
	}
	}
}
