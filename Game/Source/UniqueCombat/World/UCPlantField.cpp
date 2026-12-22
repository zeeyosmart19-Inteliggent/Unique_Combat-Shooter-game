#include "World/UCPlantField.h"
#include "Audio/UCFeedback.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Core/UCDamageTypes.h"
#include "Engine/DamageEvents.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Controller.h"
#include "GameFramework/Pawn.h"
#include "Inventory/UCInventoryComponent.h"
#include "Net/UnrealNetwork.h"
#include "Rules/Building.h"
#include "UObject/ConstructorHelpers.h"

AUCPlantField::AUCPlantField()
{
	bReplicates = true; bAlwaysRelevant = true; SetNetUpdateFrequency(5.f);
	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Trunk(TEXT("/Engine/BasicShapes/Cylinder.Cylinder")), Rock(TEXT("/Engine/BasicShapes/Sphere.Sphere")), Scrap(TEXT("/Engine/BasicShapes/Cube.Cube"));
	UStaticMesh* Mesh[] = {Trunk.Object, Rock.Object, Scrap.Object}; const TCHAR* Names[] = {TEXT("Timber"), TEXT("Stone"), TEXT("Alloy")};
	for (int32 i = 0; i < 3; ++i) { Kinds[i] = CreateDefaultSubobject<UInstancedStaticMeshComponent>(Names[i]); Kinds[i]->SetupAttachment(RootComponent); Kinds[i]->SetStaticMesh(Mesh[i]); Kinds[i]->SetMobility(EComponentMobility::Movable); Kinds[i]->SetCollisionProfileName(TEXT("BlockAll")); }
}
void AUCPlantField::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCPlantField, Gone); }
void AUCPlantField::BeginPlay()
{
	Super::BeginPlay();
	Plants = UCRules::Scatter(20261220, 0.5); InstanceOf.SetNum(Plants.size()); TArray<FTransform> T[3];
	for (int32 i = 0; i < InstanceOf.Num(); ++i)
	{
		const UCRules::FPlant& P = Plants[i]; const FVector S = P.Material == 0 ? FVector(.6, .6, 5.5) : P.Material == 1 ? FVector(2.2, 2, 1.5) : FVector(1, 1.4, 1.3);
		InstanceOf[i] = T[P.Material].Add(FTransform(FRotator(0, i * 47.0, 0), FVector(P.X, P.Y, S.Z * P.Size * (P.Material == 1 ? 35 : 50)), S * P.Size)); PlantOf[P.Material].Add(i);
	}
	for (int32 m = 0; m < 3; ++m) Kinds[m]->AddInstances(T[m], false);
	OnRep_Gone();
}
float AUCPlantField::TakeDamage(float D, const FDamageEvent& E, AController* By, AActor*)
{
	if (!HasAuthority() || D <= 0.f || !E.IsOfType(FPointDamageEvent::ClassID)) return 0.f;
	const FHitResult& H = static_cast<const FPointDamageEvent&>(E).HitInfo; int32 m = -1; for (int32 k = 0; k < 3; ++k) if (H.GetComponent() == Kinds[k]) m = k;
	if (m < 0 || !PlantOf[m].IsValidIndex(H.Item)) return 0.f;
	const uint16 Id = static_cast<uint16>(PlantOf[m][H.Item]); float& Left = Hurt.FindOrAdd(Id, MaxHp);
	if (Left <= 0.f) return 0.f;
	const bool bTool = E.DamageTypeClass && E.DamageTypeClass->IsChildOf(UUCDamageType_Harvest::StaticClass()); APawn* P = By ? By->GetPawn() : nullptr;
	if (UUCInventoryComponent* Inv = bTool && P ? P->FindComponentByClass<UUCInventoryComponent>() : nullptr) Inv->AddMaterial(static_cast<uint8>(m), UCRules::HarvestYield(Left, MaxHp, D, 40));
	if ((Left -= D) <= 0.f) { Gone.Add(Id); OnRep_Gone(); }
	return D;
}
void AUCPlantField::OnRep_Gone()
{
	if (InstanceOf.IsEmpty()) return;
	for (; Applied < Gone.Num(); ++Applied)
	{
		const int32 i = Gone[Applied]; if (!InstanceOf.IsValidIndex(i)) continue; UInstancedStaticMeshComponent* K = Kinds[Plants[i].Material]; FTransform T;
		if (!K->GetInstanceTransform(InstanceOf[i], T, true)) continue;
		UCCue::Play(this, Plants[i].Material == 0 ? TEXT("Tree_Fall") : TEXT("Rock_Break"), T.GetLocation()); T.SetLocation(T.GetLocation() - FVector(0, 0, 100000)); K->UpdateInstanceTransform(InstanceOf[i], T, true, true, true);
	}
}
