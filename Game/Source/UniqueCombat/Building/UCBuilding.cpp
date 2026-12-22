#include "Building/UCBuilding.h"
#include "Character/UCActionComponent.h"
#include "Core/UCDamageTypes.h"
#include "DrawDebugHelpers.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/DamageEvents.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/Controller.h"
#include "GameFramework/Pawn.h"
#include "Inventory/UCInventoryComponent.h"
#include "Net/UnrealNetwork.h"
#include "UObject/ConstructorHelpers.h"
using UCRules::CellXY; using UCRules::CellZ; using UCRules::EPiece;

AUCHarvestable::AUCHarvestable()
{
	bReplicates = true;
	SetNetCullDistanceSquared(FMath::Square(20000.f));
	NetDormancy = DORM_DormantAll;   // replicated once, then costs nothing until destroyed
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Shape(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	Mesh->SetStaticMesh(Shape.Object);
}
void AUCHarvestable::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCHarvestable, Material); }
float AUCHarvestable::TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer)
{
	if (!HasAuthority() || Damage <= 0.f) return 0.f;
	if (Hp < 0.f) Hp = MaxHp;
	const bool bTool = Event.DamageTypeClass && Event.DamageTypeClass->IsChildOf(UUCDamageType_Harvest::StaticClass());
	APawn* P = By ? By->GetPawn() : nullptr;
	if (UUCInventoryComponent* Inv = bTool && P ? P->FindComponentByClass<UUCInventoryComponent>() : nullptr)
		Inv->AddMaterial(Material, UCRules::HarvestYield(Hp, MaxHp, Damage, TotalYield));
	Hp -= Damage;
	if (Hp <= 0.f) Destroy();
	return Damage;
}

AUCBuildingPiece::AUCBuildingPiece()
{
	bReplicates = true;
	SetNetCullDistanceSquared(FMath::Square(30000.f));
	Tags.Add(TEXT("UCNoClimb"));   // player walls can be vaulted when low, never climbed
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Shape(TEXT("/Engine/BasicShapes/Cube.Cube"));
	Mesh->SetStaticMesh(Shape.Object);
}
void AUCBuildingPiece::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME_CONDITION(AUCBuildingPiece, Key, COND_InitialOnly);
	DOREPLIFETIME_CONDITION(AUCBuildingPiece, Material, COND_InitialOnly);
	DOREPLIFETIME(AUCBuildingPiece, DamageTaken);
}
FTransform AUCBuildingPiece::PieceTransform(const FUCPieceKey& K, uint8 RampYaw)
{
	const FVector C(K.X * CellXY, K.Y * CellXY, K.Z * CellZ);
	const double H = CellXY / 2, T = 0.2;   // T = 20 cm thickness as cube scale
	switch (static_cast<EPiece>(K.Type))
	{
	case EPiece::WallX: return FTransform(FRotator::ZeroRotator, C + FVector(0, H, CellZ / 2), FVector(T, CellXY / 100, CellZ / 100));
	case EPiece::WallY: return FTransform(FRotator::ZeroRotator, C + FVector(H, 0, CellZ / 2), FVector(CellXY / 100, T, CellZ / 100));
	case EPiece::Ramp:
	{
		const double Len = FMath::Sqrt(CellXY * CellXY + CellZ * CellZ), Pitch = FMath::RadiansToDegrees(FMath::Atan2(CellZ, CellXY));
		return FTransform(FRotator(Pitch, 90.0 * (RampYaw % 4), 0), C + FVector(H, H, CellZ / 2), FVector(Len / 100, CellXY / 100, T));
	}
	case EPiece::Roof: return FTransform(FRotator::ZeroRotator, C + FVector(H, H, 30), FVector(CellXY / 100, CellXY / 100, 0.6));
	default:           return FTransform(FRotator::ZeroRotator, C + FVector(H, H, 0), FVector(CellXY / 100, CellXY / 100, T));
	}
}
void AUCBuildingPiece::Init(const FUCPieceKey& InKey, uint8 InMaterial, uint8) { Key = InKey; Material = InMaterial; PlacedAt = GetWorld()->GetTimeSeconds(); }
float AUCBuildingPiece::TakeDamage(float Damage, const FDamageEvent&, AController*, AActor*)
{
	if (!HasAuthority() || Damage <= 0.f) return 0.f;
	DamageTaken += Damage;
	const float Hp = UCRules::HpWhileBuilding(static_cast<UCRules::EMaterial>(Material), GetWorld()->GetTimeSeconds() - PlacedAt) - DamageTaken;
	if (Hp <= 0.f) if (UUCStructureSubsystem* S = GetWorld()->GetSubsystem<UUCStructureSubsystem>()) S->DestroyPiece(Key);
	return Damage;
}

bool UUCStructureSubsystem::TouchesGround(const FUCPieceKey& K) const
{
	const FVector Base(K.X * CellXY + CellXY / 2, K.Y * CellXY + CellXY / 2, K.Z * CellZ);
	FHitResult Hit;
	FCollisionObjectQueryParams Static(ECC_WorldStatic);
	if (!GetWorld()->LineTraceSingleByObjectType(Hit, Base + FVector(0, 0, CellZ), Base - FVector(0, 0, 60), Static)) return false;
	return !Cast<AUCBuildingPiece>(Hit.GetActor());
}
bool UUCStructureSubsystem::TryPlace(const FUCPieceKey& K, uint8 Material, uint8 RampYaw)
{
	if (!Graph.Place(K.ToRules(), TouchesGround(K))) return false;
	const FTransform T = AUCBuildingPiece::PieceTransform(K, RampYaw);
	AUCBuildingPiece* P = GetWorld()->SpawnActorDeferred<AUCBuildingPiece>(AUCBuildingPiece::StaticClass(), T, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn);
	if (!P) { Graph.Destroy(K.ToRules()); return false; }
	P->Init(K, Material, RampYaw);
	P->FinishSpawning(T);
	Actors[K.ToRules()] = P;
	return true;
}
void UUCStructureSubsystem::DestroyPiece(const FUCPieceKey& K)
{
	const auto Remove = [this](const UCRules::FPieceKey& R) { const auto It = Actors.find(R); if (It == Actors.end()) return; if (AActor* A = It->second.Get()) A->Destroy(); Actors.erase(It); };
	const std::vector<UCRules::FPieceKey> Fallen = Graph.Destroy(K.ToRules());
	Remove(K.ToRules());
	for (const UCRules::FPieceKey& F : Fallen) Remove(F);
}

UUCBuildComponent::UUCBuildComponent() { PrimaryComponentTick.bCanEverTick = true; SetIsReplicatedByDefault(true); }
void UUCBuildComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME_CONDITION(UUCBuildComponent, bBuildPose, COND_SkipOwner); }
void UUCBuildComponent::ServerSetBuildPose_Implementation(bool bOn) { if (bBuildPose == bOn || !PoseLimit.Take(GetWorld()->GetTimeSeconds())) return; bBuildPose = bOn; }
FUCPieceKey UUCBuildComponent::ComputeKey(uint8& OutYaw) const
{
	const APawn* P = CastChecked<APawn>(GetOwner());
	const FRotator R = P->GetControlRotation();
	const double Feet = P->GetActorLocation().Z - P->GetSimpleCollisionHalfHeight() + 20.0;
	const FVector Flat = FRotator(0, R.Yaw, 0).Vector();
	const FVector At = P->GetActorLocation() + Flat * 260.f;
	OutYaw = static_cast<uint8>(FMath::RoundToInt(FRotator::ClampAxis(R.Yaw) / 90.f) % 4);
	const bool bUp = FRotator::NormalizeAxis(R.Pitch) > 25.f;
	FUCPieceKey K;
	K.X = UCRules::CellOf(At.X, CellXY); K.Y = UCRules::CellOf(At.Y, CellXY); K.Z = UCRules::CellOf(Feet, CellZ) + (bUp ? 1 : 0);
	switch (PieceKind)
	{
	case 1: K.Type = static_cast<uint8>(EPiece::Floor); break;
	case 2: K.Type = static_cast<uint8>(EPiece::Ramp); break;
	case 3: K.Type = static_cast<uint8>(EPiece::Roof); ++K.Z; break;
	default:
		// The wall the player faces: snap to the nearest grid line across the view direction.
		if (OutYaw % 2 == 0) { K.Type = static_cast<uint8>(EPiece::WallX); K.X = FMath::RoundToInt(At.X / CellXY); }
		else                 { K.Type = static_cast<uint8>(EPiece::WallY); K.Y = FMath::RoundToInt(At.Y / CellXY); }
	}
	return K;
}
void UUCBuildComponent::Place() { uint8 Yaw = 0; const FUCPieceKey K = ComputeKey(Yaw); ServerPlace(K, Material, Yaw); }
void UUCBuildComponent::ServerPlace_Implementation(FUCPieceKey Key, uint8 InMaterial, uint8 RampYaw)
{
	if (Key.Type > static_cast<uint8>(EPiece::Roof) || InMaterial >= static_cast<uint8>(UCRules::EMaterial::Count) || RampYaw > 3) return;
	if (!Limit.Take(GetWorld()->GetTimeSeconds())) return;
	if (FVector::Dist(GetOwner()->GetActorLocation(), AUCBuildingPiece::PieceTransform(Key, RampYaw).GetLocation()) > 900.0) return;
	UUCInventoryComponent* Inv = GetOwner()->FindComponentByClass<UUCInventoryComponent>();
	UUCStructureSubsystem* S = GetWorld()->GetSubsystem<UUCStructureSubsystem>();
	if (!Inv || !S || !Inv->SpendMaterial(InMaterial, UCRules::PieceCost)) return;
	if (!S->TryPlace(Key, InMaterial, RampYaw)) { Inv->AddMaterial(InMaterial, UCRules::PieceCost); return; }   // refund
	if (UUCActionComponent* Act = GetOwner()->FindComponentByClass<UUCActionComponent>()) Act->Start(EUCAction::Build, 0.2f);
}
void UUCBuildComponent::TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn)
{
	Super::TickComponent(Dt, Tick, Fn);
#if ENABLE_DRAW_DEBUG
	const APawn* P = Cast<APawn>(GetOwner());
	if (!bBuildMode || !P || !P->IsLocallyControlled()) return;
	uint8 Yaw = 0; const FUCPieceKey K = ComputeKey(Yaw);
	const FTransform T = AUCBuildingPiece::PieceTransform(K, Yaw);
	DrawDebugBox(GetWorld(), T.GetLocation(), T.GetScale3D() * 50.f, T.GetRotation(), FColor(90, 200, 255), false, -1.f, 0, 3.f);   // replaced by a hologram material
#endif
}
