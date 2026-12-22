#include "Inventory/UCPickup.h"
#include "Combat/UCHealthComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/OverlapResult.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "Net/UnrealNetwork.h"
#include "TimerManager.h"
#include "UObject/ConstructorHelpers.h"
#define LOCTEXT_NAMESPACE "UCPickup"

AUCPickup::AUCPickup()
{
	bReplicates = true;
	SetNetCullDistanceSquared(FMath::Square(8000.f));
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Shape(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	Mesh->SetStaticMesh(Shape.Object);
	Mesh->SetRelativeScale3D(FVector(0.35f));
	Mesh->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
	Mesh->SetCollisionResponseToAllChannels(ECR_Ignore);
	Mesh->SetCollisionResponseToChannel(ECC_WorldDynamic, ECR_Overlap);
}
void AUCPickup::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCPickup, Stack); }
void AUCPickup::BeginPlay() { Super::BeginPlay(); if (HasAuthority()) GetWorldTimerManager().SetTimer(MagnetTimer, this, &AUCPickup::Attract, 0.25f, true, 1.f); }
void AUCPickup::Attract()
{
	const FUCItemDef* D = UCItems::Find(Stack.ItemId);
	if (!D || D->Type != EUCItemType::Ammo) { GetWorldTimerManager().ClearTimer(MagnetTimer); return; }
	TArray<FOverlapResult> Near; GetWorld()->OverlapMultiByObjectType(Near, GetActorLocation(), FQuat::Identity, FCollisionObjectQueryParams(ECC_Pawn), FCollisionShape::MakeSphere(160.f));
	for (const FOverlapResult& O : Near)
	{
		APawn* P = Cast<APawn>(O.GetActor()); const UUCHealthComponent* H = P ? P->FindComponentByClass<UUCHealthComponent>() : nullptr;
		if (!H || !H->IsAlive() || GetWorld()->LineTraceTestByChannel(GetActorLocation() + FVector(0, 0, 30), P->GetActorLocation(), ECC_Visibility, FCollisionQueryParams(SCENE_QUERY_STAT(UCMagnet), false, P))) continue;
		ServerInteract(P); if (IsActorBeingDestroyed()) return;
	}
}
void AUCPickup::ServerInteract(APawn* User)
{
	UUCInventoryComponent* Inv = User ? User->FindComponentByClass<UUCInventoryComponent>() : nullptr;
	if (!Inv || Stack.Count <= 0) return;
	Stack.Count = Inv->AddItem(Stack);
	if (Stack.Count <= 0) Destroy();
}
FText AUCPickup::GetPrompt() const
{
	const FUCItemDef* D = UCItems::Find(Stack.ItemId);
	return D ? FText::Format(LOCTEXT("Take", "Take {0} x{1}"), D->Name, Stack.Count) : FText::GetEmpty();
}

AUCLootContainer::AUCLootContainer()
{
	bReplicates = true;
	SetNetCullDistanceSquared(FMath::Square(10000.f));
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Shape(TEXT("/Engine/BasicShapes/Cube.Cube"));
	Mesh->SetStaticMesh(Shape.Object);
	Mesh->SetRelativeScale3D(SizeOf(Kind));
}
FVector AUCLootContainer::SizeOf(EUCContainer K) { return K == EUCContainer::Locker ? FVector(.6, .5, 1.8) : K == EUCContainer::Vending ? FVector(1.0, .8, 1.9) : K == EUCContainer::Safe ? FVector(.8, .8, .9) : FVector(1.2, .7, .7); }
void AUCLootContainer::BeginPlay()
{
	Super::BeginPlay(); if (!bOpened) Mesh->SetRelativeScale3D(SizeOf(Kind));
	if (HasAuthority() && Kind == EUCContainer::Safe) MinRarity = FMath::Max<uint8>(MinRarity, 2);
	if (HasAuthority() && Kind == EUCContainer::Locker) Rolls = 1;
}
void AUCLootContainer::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCLootContainer, bOpened); DOREPLIFETIME_CONDITION(AUCLootContainer, Kind, COND_InitialOnly); }
void AUCLootContainer::ServerInteract(APawn*)
{
	if (bOpened) return;
	bOpened = true; OnRep_Opened();
	if (Kind == EUCContainer::Vending)
	{
		const FUCSlot Goods[] = {FUCSlot{30, 3}, FUCSlot{31, 1}, FUCSlot{UCItems::AmmoItem(EUCAmmo::Light), 30}};
		for (int32 i = 0; i < UE_ARRAY_COUNT(Goods); ++i) if (AUCPickup* P = GetWorld()->SpawnActor<AUCPickup>(GetActorLocation() + GetActorForwardVector() * 110.0 + GetActorRightVector() * (i - 1) * 45.0 - FVector(0, 0, 60), FRotator::ZeroRotator)) P->SetStack(Goods[i]);
		return;
	}
	for (int32 i = 0; i < Rolls; ++i) SpawnRoll(*GetWorld(), GetActorLocation() + FRotator(0, 360.f / FMath::Max(1, Rolls) * i, 0).Vector() * 110.f, MinRarity);
}
void AUCLootContainer::SpawnRoll(UWorld& World, const FVector& At, uint8 MinRarity)
{
	const auto& Table = UCItems::DefaultLoot();
	const int32 Pick = UCRules::PickWeighted(Table, FMath::FRand());
	const FUCItemDef* D = Pick < 0 ? nullptr : UCItems::Find(Table[Pick].ItemId);
	if (!D) return;
	const UCRules::FLootEntry& E = Table[Pick];
	FUCSlot S; S.ItemId = E.ItemId; S.Count = FMath::RandRange(E.MinCount, E.MaxCount); S.Rarity = FMath::Max(MinRarity, static_cast<uint8>(E.Rarity));
	if (D->Type == EUCItemType::Weapon) S.LoadedAmmo = D->Weapon.MagazineSize;
	if (AUCPickup* P = World.SpawnActor<AUCPickup>(At, FRotator::ZeroRotator)) P->SetStack(S);
	if (D->Type != EUCItemType::Weapon || D->Ammo == EUCAmmo::None) return;
	FUCSlot A; A.ItemId = UCItems::AmmoItem(D->Ammo); A.Count = FMath::Max(1, D->Weapon.MagazineSize * 2);
	if (AUCPickup* P = World.SpawnActor<AUCPickup>(At + FVector(45, 25, 0), FRotator::ZeroRotator)) P->SetStack(A);
}
void AUCLootContainer::OnRep_Opened() { if (!bOpened) return; FVector S = SizeOf(Kind); if (Kind == EUCContainer::Crate) S.Z = .25; else S.X *= .6; Mesh->SetRelativeScale3D(S); }
FText AUCLootContainer::GetPrompt() const { return bOpened ? FText::GetEmpty() : Kind == EUCContainer::Locker ? LOCTEXT("OpenLocker", "Open locker") : Kind == EUCContainer::Vending ? LOCTEXT("UseVending", "Take from the machine") : Kind == EUCContainer::Safe ? LOCTEXT("OpenSafe", "Hold to open the safe") : LOCTEXT("Open", "Open supply crate"); }
#undef LOCTEXT_NAMESPACE
