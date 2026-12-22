#include "World/UCGreyboxIsland.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Inventory/UCPickup.h"
#include "Net/UnrealNetwork.h"
#include "Vehicles/UCVehicle.h"
#include "World/UCInteractables.h"
#include "World/UCPlantField.h"
#include "World/UCSky.h"
#include "World/UCTraversalWorld.h"

static constexpr double LakeHalfX = 3200.0, LakeHalfY = 2400.0, LakeDepth = 600.0, LakeSurface = -45.0;

AUCGreyboxIsland::AUCGreyboxIsland()
{
	bReplicates = true; bAlwaysRelevant = true;
	PrimaryActorTick.bCanEverTick = true; PrimaryActorTick.TickInterval = 0.5f; PrimaryActorTick.bAllowTickOnDedicatedServer = false;
	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));
}
void AUCGreyboxIsland::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCGreyboxIsland, Glass); }
UInstancedStaticMeshComponent* AUCGreyboxIsland::Section(const TCHAR* Name)
{
	UInstancedStaticMeshComponent* C = NewObject<UInstancedStaticMeshComponent>(this, Name);
	C->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"))); C->SetMobility(EComponentMobility::Movable); C->SetCollisionProfileName(TEXT("BlockAll")); C->SetupAttachment(RootComponent); C->RegisterComponent();
	Sections.Add(C); return C;
}
static FTransform ToTransform(const UCRules::FBox& B) { return FTransform(FRotator::ZeroRotator, FVector(B.X, B.Y, B.Z), FVector(B.SX, B.SY, B.SZ) / 100.0); }
void AUCGreyboxIsland::BeginPlay()
{
	Super::BeginPlay();
	// Same seeded layout everywhere. A client that built something else would fall through floors, so nothing here may depend on settings.
	for (int32 i = 0; i < UE_ARRAY_COUNT(UCRules::WorldPois); ++i) Section(*FString::Printf(TEXT("Location%d"), i));
	const UCRules::FTunnels Tunnels = UCRules::BuildTunnels();
	BuildGround(Tunnels);
	if (HasAuthority()) { Glass = GetWorld()->SpawnActor<AUCGlassField>(); GetWorld()->SpawnActor<AUCSkyManager>(); GetWorld()->SpawnActor<AUCPlantField>(); }
	for (const UCRules::FBuildingSpot& S : UCRules::WorldBuildings) BuildBuilding(S);
	BuildLandmarks(); BuildUnderground(Tunnels);
	if (HasAuthority()) { for (const FTransform& T : PaneList) Glass->AddPane(T); bPanesDone = true; SpawnVehicles(); }
}
void AUCGreyboxIsland::Tick(float Dt)
{
	Super::Tick(Dt);
	if (!bPanesDone && Glass) { for (const FTransform& T : PaneList) Glass->AddPane(T); bPanesDone = true; PaneList.Empty(); }
	// Only the lamps near the player are on.
	const APlayerController* PC = GetWorld()->GetFirstPlayerController(); if (!PC) return;
	FVector Eye; FRotator R; PC->GetPlayerViewPoint(Eye, R);
	for (UPointLightComponent* L : Lamps) L->SetVisibility(FVector::DistSquared(Eye, L->GetComponentLocation()) < FMath::Square(4500.0));
	const bool bNight = AUCSkyManager::IsNight(this);
	for (UPointLightComponent* L : NightLamps) L->SetVisibility(bNight && (L->AttenuationRadius > 3000.f || FVector::DistSquared(Eye, L->GetComponentLocation()) < FMath::Square(6000.0)));
}
UPointLightComponent* AUCGreyboxIsland::Lamp(const FVector& At, float Strength, float Radius, const FLinearColor& Color)
{
	UPointLightComponent* L = NewObject<UPointLightComponent>(this); L->SetupAttachment(RootComponent); L->SetMobility(EComponentMobility::Movable); L->SetIntensity(Strength); L->SetAttenuationRadius(Radius); L->SetLightColor(Color); L->SetCastShadows(false); L->RegisterComponent(); L->SetWorldLocation(At); return L;
}
void AUCGreyboxIsland::BuildLandmarks()
{
	// Only height and place of each landmark, so sight lines can be judged. The real shapes are described in Docs/design/poi_sheets.
	for (int32 i = 0; i < UE_ARRAY_COUNT(UCRules::WorldPois); ++i)
	{
		const UCRules::FWorldPoi& P = UCRules::WorldPois[i]; const double H = P.MarkHeight, W = FMath::Clamp(H * 0.12, 200.0, 900.0); TArray<FTransform> T;
		const auto Block = [&](double X, double Z0, double Z1, double SX, double SY) { T.Add(FTransform(FRotator::ZeroRotator, FVector(P.MarkX + X, P.MarkY, (Z0 + Z1) / 2), FVector(SX, SY, Z1 - Z0) / 100.0)); };
		Block(0, 0, H * .5, W, W); Block(0, H * .5, H * .85, W * .7, W * .7); Block(0, H * .85, H, W * .4, W * .4); Block(i % 2 ? W : -W, H * .62, H * .7, W * 2, W * .4);   // the arm points another way at every second place
		Sections[i]->AddInstances(T, false);
		if (GetNetMode() != NM_DedicatedServer) NightLamps.Add(Lamp(FVector(P.MarkX, P.MarkY, H + 150), 60000.f, 5000.f, FLinearColor(1.f, .45f, .2f)));
	}
}
void AUCGreyboxIsland::BuildGround(const UCRules::FTunnels& Tunnels)
{
	const double H = UCRules::WorldWidth / 2; const UCRules::FLakeData& L = UCRules::WorldLakes[0];
	std::vector<UCRules::FRect> Holes = Tunnels.GroundHoles; Holes.push_back({L.X - LakeHalfX, L.Y - LakeHalfY, L.X + LakeHalfX, L.Y + LakeHalfY});
	TArray<FTransform> T;
	const auto Slab = [&](double X0, double Y0, double X1, double Y1, double Top, double Thick) { T.Add(FTransform(FRotator::ZeroRotator, FVector((X0 + X1) / 2, (Y0 + Y1) / 2, Top - Thick / 2), FVector((X1 - X0) / 100, (Y1 - Y0) / 100, Thick / 100))); };
	for (const UCRules::FRect& R : UCRules::CutHoles({-H, -H, H, H}, Holes)) Slab(R.X0, R.Y0, R.X1, R.Y1, 0, 100);
	// A small lake for swimming: a basin with steps on the short sides.
	const double X0 = L.X - LakeHalfX, X1 = L.X + LakeHalfX, Y0 = L.Y - LakeHalfY, Y1 = L.Y + LakeHalfY;
	Slab(X0, Y0, X1, Y1, -LakeDepth, 50); Slab(X0 - 50, Y0, X0, Y1, 0, LakeDepth); Slab(X1, Y0, X1 + 50, Y1, 0, LakeDepth); Slab(X0, Y0 - 50, X1, Y0, 0, LakeDepth); Slab(X0, Y1, X1, Y1 + 50, 0, LakeDepth);
	for (int32 i = 0; i < 14; ++i) Slab(X0 + i * 60, Y0, X0 + (i + 1) * 60, Y1, -40.0 * (i + 1), 40);
	Section(TEXT("Ground"))->AddInstances(T, false);
	UUCTraversalWorld* W = GetWorld()->GetSubsystem<UUCTraversalWorld>();
	W->Water = UCRules::FWaterMap(); W->Water.SeaLevel = -100000; W->Water.Lakes.push_back({L.X, L.Y, LakeHalfX * 1.42, LakeHalfY * 1.42, LakeSurface}); W->bHasWater = true;
	if (GetNetMode() == NM_DedicatedServer) return;
	UStaticMeshComponent* Surface = NewObject<UStaticMeshComponent>(this, TEXT("LakeSurface")); Surface->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Plane.Plane"))); Surface->SetMobility(EComponentMobility::Movable); Surface->SetupAttachment(RootComponent); Surface->SetCollisionEnabled(ECollisionEnabled::NoCollision); Surface->RegisterComponent();
	Surface->SetWorldLocation(FVector(L.X, L.Y, LakeSurface)); Surface->SetWorldScale3D(FVector(LakeHalfX / 50, LakeHalfY / 50, 1));
	if (UMaterialInterface* M = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/UC/Core/M_Water_Greybox.M_Water_Greybox"), nullptr, LOAD_NoWarn | LOAD_Quiet)) Surface->SetMaterial(0, M);
}
void AUCGreyboxIsland::BuildBuilding(const UCRules::FBuildingSpot& Spot)
{
	const UCRules::FBuildingType& Type = UCRules::BuildingTypes[Spot.Type];
	const UCRules::FLayout L = UCRules::BuildBuilding(Type, static_cast<uint32>(Spot.X * 31 + Spot.Y));
	const FTransform Base(FRotator(0, Spot.Yaw, 0), FVector(Spot.X, Spot.Y, 0)); TArray<FTransform> Solid;
	for (const UCRules::FBox& B : L.Boxes) (B.bGlass ? PaneList : Solid).Add(ToTransform(B) * Base);
	Sections[Spot.Poi]->AddInstances(Solid, false);
	for (const UCRules::FSpot& S : L.Ladders)
		if (AUCLadder* A = GetWorld()->SpawnActorDeferred<AUCLadder>(AUCLadder::StaticClass(), FTransform(FRotator(0, S.Yaw, 0), FVector(S.X, S.Y, S.Z)) * Base)) { A->Length = L.LadderLength; A->FinishSpawning(FTransform(FRotator(0, S.Yaw, 0), FVector(S.X, S.Y, S.Z)) * Base); }   // the same on every machine, not replicated
	if (GetNetMode() != NM_DedicatedServer)
		for (const UCRules::FDoorway& D : L.Doors) if (D.bOutside && D.Z < 100) { const FVector Out = FVector(D.X, D.Y, 0).GetSafeNormal() * 60; NightLamps.Add(Lamp(Base.TransformPosition(FVector(D.X, D.Y, D.Z + D.Height + 30) + Out), 5000.f, 1100.f, FLinearColor(1.f, .85f, .65f))); break; }
	if (!HasAuthority()) return;
	UWorld* W = GetWorld(); int32 Inside = 0;
	for (const UCRules::FDoorway& D : L.Doors)
	{
		if (D.Kind == UCRules::EOpening::Lift || (!D.bOutside && ++Inside % 3)) continue;   // every third inside doorway has a door
		const FTransform T = FTransform(FRotator(0, D.bAlongY ? 0 : 90, 0), FVector(D.X, D.Y, D.Z)) * Base;
		if (AUCDoor* A = W->SpawnActorDeferred<AUCDoor>(AUCDoor::StaticClass(), T)) { A->Kind = D.Kind == UCRules::EOpening::Garage ? 2 : 0; A->Opening = FVector2D(D.Width, D.Height); A->FinishSpawning(T); }
	}
	const FName Kindred(UTF8_TO_TCHAR(Type.Style)); int32 Nth = 0;
	for (const UCRules::FSpot& S : L.Chests)
	{
		// The first of three or more is a safe. Camps have lockers, single-storey town buildings a machine with bandages.
		const EUCContainer Box = Nth == 0 && L.Chests.size() >= 3 ? EUCContainer::Safe : Kindred == TEXT("military") ? EUCContainer::Locker : Nth == 0 && Kindred == TEXT("city") && Type.Floors == 1 ? EUCContainer::Vending : EUCContainer::Crate; ++Nth;
		const FTransform T(FRotator(0, Spot.Yaw + S.Yaw, 0), Base.TransformPosition(FVector(S.X, S.Y, S.Z + AUCLootContainer::SizeOf(Box).Z * 50)));
		if (AUCLootContainer* C = W->SpawnActorDeferred<AUCLootContainer>(AUCLootContainer::StaticClass(), T, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn)) { C->Kind = Box; C->FinishSpawning(T); }
	}
	for (const UCRules::FSpot& S : L.Loot) if (FMath::FRand() < 0.55f) AUCLootContainer::SpawnRoll(*W, Base.TransformPosition(FVector(S.X, S.Y, S.Z + 20)));
	if (L.bLift) { const FTransform T = FTransform(FVector(L.Lift.X, L.Lift.Y, 5)) * Base; if (AUCElevator* E = W->SpawnActorDeferred<AUCElevator>(AUCElevator::StaticClass(), T)) { E->Stops = L.LiftStops; E->Storey = L.Storey; E->FinishSpawning(T); } }
	// Cover in front of the long sides of industrial, military and farm buildings.
	const FName Style(UTF8_TO_TCHAR(Type.Style)); if (Style != TEXT("industrial") && Style != TEXT("military") && Style != TEXT("farm")) return;
	for (int32 i = 0; i < 3; ++i) { const FTransform T = FTransform(FVector((i - 1) * L.W * 0.35, L.D / 2 + 180, i == 1 ? 48 : 50)) * Base; if (AUCBreakable* B = W->SpawnActorDeferred<AUCBreakable>(AUCBreakable::StaticClass(), T)) { B->Kind = i == 1 ? 1 : i == 2 ? 2 : 0; B->FinishSpawning(T); } }
}
void AUCGreyboxIsland::BuildUnderground(const UCRules::FTunnels& Tunnels)
{
	TArray<FTransform> T; for (const UCRules::FBox& B : Tunnels.Boxes) T.Add(ToTransform(B)); Section(TEXT("Underground"))->AddInstances(T, false);
	if (GetNetMode() != NM_DedicatedServer) for (const UCRules::FSpot& S : Tunnels.Lights) Lamps.Add(Lamp(FVector(S.X, S.Y, S.Z), 4000.f, 1300.f, FLinearColor(1.f, .82f, .6f)));
	if (!HasAuthority()) return;
	UWorld* W = GetWorld(); const double Floor = -UCRules::TunnelDepth; int32 Iron = INDEX_NONE, Vault = INDEX_NONE; TArray<FVector> Clues;
	for (int32 i = 0; i < UE_ARRAY_COUNT(UCRules::TunnelNodes); ++i)
	{
		const UCRules::FTunnelNode& N = UCRules::TunnelNodes[i]; const FString Kind(UTF8_TO_TCHAR(N.Kind)); const FVector C(N.X, N.Y, Floor);
		if (Kind == TEXT("vault")) { Vault = i; for (int32 k = 0; k < 4; ++k) if (AUCLootContainer* L = W->SpawnActor<AUCLootContainer>(C + FVector(N.W * .3, (k - 1.5) * 260, 35), FRotator(0, 90, 0))) { L->Rolls = 3; L->MinRarity = 2; } continue; }
		for (int32 k = 0; k < (Kind == TEXT("junction") ? 0 : Kind == TEXT("bunker") ? 3 : 2); ++k) W->SpawnActor<AUCLootContainer>(C + FVector((k % 2 ? 1 : -1) * (N.W / 2 - 120), (k < 2 ? 1 : -1) * (N.D / 2 - 120), 35), FRotator::ZeroRotator);
		if (Kind == TEXT("utility") && Clues.Num() < 3) Clues.Add(C + FVector(N.W / 2 - 40, N.D / 2 - 150, 180));
	}
	for (const UCRules::FTunnelLink& L : UCRules::TunnelLinks) if (L.B == Vault) Iron = L.A;
	if (Vault == INDEX_NONE || Iron == INDEX_NONE || Clues.Num() < 3) return;
	// The secret wall closes the corridor to the vault. Clues hang in three other rooms.
	const UCRules::FTunnelNode &I = UCRules::TunnelNodes[Iron], &V = UCRules::TunnelNodes[Vault]; const double Side = V.X > I.X ? 1 : -1; const FVector At(I.X + Side * (I.W / 2 + 15), I.Y, Floor);
	AUCSecretDoor* Door = W->SpawnActor<AUCSecretDoor>(At, FRotator::ZeroRotator); if (!Door) return;
	const std::array<uint8, 3> Answer = Door->Reset(FMath::Rand32());
	for (uint8 k = 0; k < 3; ++k)
	{
		if (AUCDial* D = W->SpawnActor<AUCDial>(At + FVector(-Side * 25, 260 + k * 80, 140), FRotator(0, Side > 0 ? 180 : 0, 0))) { D->Door = Door; D->Index = k; D->OnRep_Symbol(); }
		if (AUCClue* C = W->SpawnActor<AUCClue>(Clues[k], FRotator(0, 180, 0))) { C->Index = k; C->Symbol = Answer[k]; C->OnRep_Clue(); }
	}
}
void AUCGreyboxIsland::SpawnVehicles()
{
	// At most 25 for a match, picked from all places. The flat map has water for boats in one lake only.
	constexpr int32 Cap = 25; TArray<int32> Pick; const UCRules::FLakeData& L = UCRules::WorldLakes[0];
	for (int32 i = 0; i < UE_ARRAY_COUNT(UCRules::WorldVehicles); ++i) if (UCRules::WorldVehicles[i].Kind != 3) Pick.Add(i);
	for (int32 i = Pick.Num() - 1; i > 0; --i) Pick.Swap(i, FMath::RandRange(0, i));
	const auto Put = [this](int32 Kind, const FVector& At, double Yaw) { const FTransform T(FRotator(0, Yaw, 0), At); if (AUCVehicle* V = GetWorld()->SpawnActorDeferred<AUCVehicle>(AUCVehicle::StaticClass(), T, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn)) { V->Kind = static_cast<uint8>(Kind); V->FinishSpawning(T); } };
	for (int32 i = 0; i < FMath::Min(Cap - 1, Pick.Num()); ++i) { const UCRules::FVehicleSpot& S = UCRules::WorldVehicles[Pick[i]]; Put(S.Kind, FVector(S.X, S.Y, 130), S.Yaw); }
	Put(3, FVector(L.X + 600, L.Y, LakeSurface + 90), 0);
}
