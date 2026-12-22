#include "Cosmetics/UCCosmeticComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "Character/UCActionComponent.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Core/UCClasses.h"
#include "Core/UCLog.h"
#include "Engine/AssetManager.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "Inventory/UCItemRegistry.h"
#include "Net/UnrealNetwork.h"
#include "Rendering/SkeletalMeshRenderData.h"
#include "Scalability.h"
#include "SkeletalMeshMerge.h"
static constexpr int32 NumSlots = static_cast<int32>(EUCCosmeticSlot::Count);

UCRules::FAppearance FUCCharacterAppearance::ToRules() const
{
	UCRules::FAppearance A; using L = UCRules::ELook;
	for (int32 i = 0; i < FMath::Min<int32>(FaceMorphs.Num(), UCRules::NumFaceSliders); ++i) A.Face[i] = FaceMorphs[i];
	A[L::SkinTone] = SkinTone; A[L::EyeColor] = EyeColor; A[L::HairStyle] = HairStyle; A[L::HairColor] = HairColor; A[L::FacialHair] = FacialHair; A[L::Scar] = Scar; A[L::Tattoo] = Tattoo; A[L::Body] = Body;
	return UCRules::Sanitise(A);
}
FUCCharacterAppearance FUCCharacterAppearance::From(const UCRules::FAppearance& A)
{
	FUCCharacterAppearance R; using L = UCRules::ELook;
	R.FaceMorphs.Append(A.Face.data(), static_cast<int32>(A.Face.size()));
	R.SkinTone = A[L::SkinTone]; R.EyeColor = A[L::EyeColor]; R.HairStyle = A[L::HairStyle]; R.HairColor = A[L::HairColor]; R.FacialHair = A[L::FacialHair]; R.Scar = A[L::Scar]; R.Tattoo = A[L::Tattoo]; R.Body = A[L::Body];
	return R;
}

UUCCosmeticComponent::UUCCosmeticComponent()
{
	SetIsReplicatedByDefault(true);
	PrimaryComponentTick.bCanEverTick = true;
	PrimaryComponentTick.bAllowTickOnDedicatedServer = false;
	PrimaryComponentTick.TickInterval = 0.1f;
	EquippedIds.SetNum(NumSlots);
}
void UUCCosmeticComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(UUCCosmeticComponent, EquippedIds);
	DOREPLIFETIME(UUCCosmeticComponent, Appearance);
}
ACharacter* UUCCosmeticComponent::Char() const { return Cast<ACharacter>(GetOwner()); }
void UUCCosmeticComponent::ServerSetEquipped(EUCCosmeticSlot Slot, FPrimaryAssetId Item)
{
	check(GetOwner()->HasAuthority());
	if (Slot >= EUCCosmeticSlot::Count) return;
	EquippedIds[(int32)Slot] = Item.IsValid() ? Item.PrimaryAssetName : NAME_None;
	OnRep_Equipped();   // apply locally on listen servers; dedicated servers skip meshes
}
void UUCCosmeticComponent::ServerSetAppearance(const FUCCharacterAppearance& A)
{
	check(GetOwner()->HasAuthority());
	Appearance = FUCCharacterAppearance::From(A.ToRules());
	OnRep_Appearance();
}
void UUCCosmeticComponent::OnRep_Equipped() { RefreshAll(); }
void UUCCosmeticComponent::OnRep_Appearance()
{
	if (IsRunningDedicatedServer() || !Char() || !Char()->GetMesh()) return;
	if (Bodies.IsValidIndex(Appearance.Body) && !Bodies[Appearance.Body].IsNull())
	{
		TWeakObjectPtr<UUCCosmeticComponent> Weak(this); const TSoftObjectPtr<USkeletalMesh> Want = Bodies[Appearance.Body];
		UAssetManager::GetStreamableManager().RequestAsyncLoad(Want.ToSoftObjectPath(), FStreamableDelegate::CreateLambda([Weak, Want]()
		{
			ACharacter* C = Weak.IsValid() ? Weak->Char() : nullptr;
			if (!C || !Want.Get()) return;
			if (C->GetMesh()->GetSkeletalMeshAsset() != Want.Get()) C->GetMesh()->SetSkeletalMeshAsset(Want.Get());
			Weak->RefreshAll();
		}));
	}
	RefreshAll();
}
void UUCCosmeticComponent::ApplyAppearance(USkinnedMeshComponent* Body, const UCRules::FAppearance& A, bool bMorphs)
{
	if (!Body) return;
	using L = UCRules::ELook;
	if (USkeletalMeshComponent* Mesh = Cast<USkeletalMeshComponent>(Body))
	{
		Mesh->ClearMorphTargets();
		if (bMorphs) for (int32 i = 0; i < UCRules::NumFaceSliders; ++i)
		{
			const float V = UCRules::ByteToMorph(A.Face[i]);
			const FString Name = UTF8_TO_TCHAR(UCRules::FaceSliders()[i].Morph);
			if (V != 0.f) Mesh->SetMorphTarget(V > 0.f ? FName(*Name) : FName(*(Name + TEXT("_neg"))), FMath::Abs(V));
		}
	}
	// Names are fixed by Docs/art/character_pipeline.md, section 9.
	Body->SetScalarParameterValueOnMaterials(TEXT("SkinTone"), A[L::SkinTone] / 255.f);
	Body->SetScalarParameterValueOnMaterials(TEXT("EyeColor"), A[L::EyeColor]);
	Body->SetScalarParameterValueOnMaterials(TEXT("HairColor"), A[L::HairColor]);
	Body->SetScalarParameterValueOnMaterials(TEXT("ScarMask"), A[L::Scar] ? 1.f : 0.f);
	Body->SetScalarParameterValueOnMaterials(TEXT("ScarIndex"), A[L::Scar]);
	Body->SetScalarParameterValueOnMaterials(TEXT("TattooMask"), A[L::Tattoo] ? 1.f : 0.f);
	Body->SetScalarParameterValueOnMaterials(TEXT("TattooIndex"), A[L::Tattoo]);
}

FName UUCCosmeticComponent::WantedId(int32 i) const
{
	const FName Id = EquippedIds.IsValidIndex(i) ? EquippedIds[i] : NAME_None;
	if (!Id.IsNone()) return Id;
	if (i == static_cast<int32>(EUCCosmeticSlot::Hair)) return HairAsset(Appearance.HairStyle);
	if (i == static_cast<int32>(EUCCosmeticSlot::Face)) return FacialHairAsset(Appearance.FacialHair);
	return NAME_None;
}
void UUCCosmeticComponent::RefreshAll()
{
	if (IsRunningDedicatedServer()) return;     // cosmetic only
	DropMerged();
	for (int32 i = 0; i < NumSlots; ++i) ApplySlot(i);
	RefreshParts();
}
void UUCCosmeticComponent::ApplySlot(int32 SlotIndex)
{
	if (!Char() || !Char()->GetMesh()) return;
	if (SlotComps.Num() < NumSlots) { SlotComps.SetNumZeroed(NumSlots); SlotDefs.SetNumZeroed(NumSlots); }
	const FName Id = WantedId(SlotIndex);
	if (Id.IsNone()) { SlotDefs[SlotIndex] = nullptr; if (SlotComps[SlotIndex]) SlotComps[SlotIndex]->SetSkeletalMesh(nullptr); return; }
	TWeakObjectPtr<UUCCosmeticComponent> Weak(this);
	UAssetManager::Get().LoadPrimaryAsset(FPrimaryAssetId("Cosmetic", Id), {}, FStreamableDelegate::CreateLambda([Weak, SlotIndex, Id]()
	{
		const UUCCosmeticDefinition* Def = Weak.IsValid() ? Cast<UUCCosmeticDefinition>(UAssetManager::Get().GetPrimaryAssetObject(FPrimaryAssetId("Cosmetic", Id))) : nullptr;
		if (!Def) return;
		TArray<FSoftObjectPath> Paths = {Def->Mesh.ToSoftObjectPath()};
		for (const TSoftObjectPtr<UMaterialInterface>& M : Def->MaterialOverrides) if (!M.IsNull()) Paths.Add(M.ToSoftObjectPath());
		UAssetManager::GetStreamableManager().RequestAsyncLoad(Paths, FStreamableDelegate::CreateLambda([Weak, SlotIndex, Id]() { if (Weak.IsValid()) Weak->Finished(SlotIndex, Id); }));
	}));
}
void UUCCosmeticComponent::Finished(int32 SlotIndex, FName Id)
{
	if (WantedId(SlotIndex) != Id || !Char() || !Char()->GetMesh()) return;   // changed while loading
	const UUCCosmeticDefinition* Def = Cast<UUCCosmeticDefinition>(UAssetManager::Get().GetPrimaryAssetObject(FPrimaryAssetId("Cosmetic", Id)));
	if (!Def) return;
	TObjectPtr<USkeletalMeshComponent>& C = SlotComps[SlotIndex];
	if (!C)
	{
		const EUCCosmeticSlot Slot = static_cast<EUCCosmeticSlot>(SlotIndex);
		const FName Socket = Slot == EUCCosmeticSlot::Back ? FName(TEXT("back_pack")) : Slot == EUCCosmeticSlot::Glider ? FName(TEXT("glider_root")) : Slot == EUCCosmeticSlot::Tool ? FName(TEXT("harvest_tool")) : NAME_None;
		C = NewObject<USkeletalMeshComponent>(Char());
		C->SetupAttachment(Char()->GetMesh(), Socket);
		if (Socket.IsNone()) C->SetLeaderPoseComponent(Char()->GetMesh());      // share the body skeleton pose, no extra anim cost
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->RegisterComponent();
	}
	C->SetSkeletalMesh(Def->Mesh.Get());
	C->EmptyOverrideMaterials();
	for (int32 i = 0; i < Def->MaterialOverrides.Num(); ++i) if (UMaterialInterface* M = Def->MaterialOverrides[i].Get()) C->SetMaterial(i, M);
	SlotDefs[SlotIndex] = Def;
	DropMerged();
	RefreshParts();
}
void UUCCosmeticComponent::RefreshParts()
{
	USkeletalMeshComponent* Body = Char() ? Char()->GetMesh() : nullptr;
	if (!Body || SlotComps.IsEmpty()) return;
	std::vector<int> Worn;
	for (const UUCCosmeticDefinition* D : SlotDefs) if (D) Worn.push_back(D->HiddenRegions);
	const int32 Hidden = UCRules::MergeHidden(Worn);
	if (USkeletalMeshComponent* Hair = SlotComps[static_cast<int32>(EUCCosmeticSlot::Hair)]) Hair->SetVisibility((Hidden & (UCRules::RegionHair | UCRules::RegionHead)) == 0);
	if (USkeletalMeshComponent* Beard = SlotComps[static_cast<int32>(EUCCosmeticSlot::Face)]) Beard->SetVisibility((Hidden & UCRules::RegionHead) == 0);
	if (const FSkeletalMeshRenderData* R = Body->GetSkeletalMeshRenderData())
	{
		static const TPair<FName, int32> Parts[] = {{TEXT("Torso"), UCRules::RegionTorso}, {TEXT("Legs"), UCRules::RegionLegs}, {TEXT("Feet"), UCRules::RegionFeet}, {TEXT("Hands"), UCRules::RegionHands}, {TEXT("Head"), UCRules::RegionHead}};
		const TArray<FName> Names = Body->GetMaterialSlotNames();
		for (int32 Lod = 0; Lod < R->LODRenderData.Num(); ++Lod)
			for (int32 s = 0; s < R->LODRenderData[Lod].RenderSections.Num(); ++s)
			{
				const int32 Mat = R->LODRenderData[Lod].RenderSections[s].MaterialIndex;
				for (const auto& P : Parts) if (Names.IsValidIndex(Mat) && Names[Mat] == P.Key) Body->ShowMaterialSection(Mat, s, (Hidden & P.Value) == 0, Lod);
			}
	}
	ApplyAppearance(Body, Appearance.ToRules(), Detail == UCRules::EOutfitDetail::Full);
	for (USkeletalMeshComponent* C : SlotComps) ApplyAppearance(C, Appearance.ToRules(), Detail == UCRules::EOutfitDetail::Full);   // beards and hats follow the face shape
	bTeamTinted = false; TintedRarity = 255;
}

void UUCCosmeticComponent::TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn)
{
	Super::TickComponent(Dt, Tick, Fn);
	const AUCCharacter* C = Cast<AUCCharacter>(GetOwner());
	const APlayerController* PC = GetWorld()->GetFirstPlayerController();
	if (!C || !PC || C->Actions->IsDead()) return;
	RefreshDetail();

	if (SlotComps.Num() == NumSlots) if (USkeletalMeshComponent* Glider = SlotComps[static_cast<int32>(EUCCosmeticSlot::Glider)]) Glider->SetVisibility(C->GetUCMovement()->IsGliding());
	// Rarity colour on the item in hand.
	USkinnedMeshComponent* Held = C->Actions->GetHeldMesh();
	if (Held && (Held != TintedHeld || HeldRarity != TintedRarity))
	{
		const FLinearColor Col = UCItems::RarityColor(static_cast<UCRules::ERarity>(HeldRarity));
		Held->SetVectorParameterValueOnMaterials(TEXT("RarityColor"), FVector(Col.R, Col.G, Col.B));
		Held->SetScalarParameterValueOnMaterials(TEXT("RarityPulse"), HeldRarity >= 3 ? 1.f : 0.f);
		TintedHeld = Held; TintedRarity = HeldRarity;
	}
	// A soft tint marks team mates. Enemies never get one.
	const bool bMate = PC->GetPawn() && PC->GetPawn() != C && AUCPlayerState::AreTeammates(PC->GetPawn(), C);
	if (bMate != bTeamTinted)
	{
		bTeamTinted = bMate;
		for (USkeletalMeshComponent* S : SlotComps) if (S) { S->SetVectorParameterValueOnMaterials(TEXT("TeamTint"), FVector(0.2, 0.75, 1.0)); S->SetScalarParameterValueOnMaterials(TEXT("TeamTintAmount"), bMate ? 0.25f : 0.f); }
	}
}
void UUCCosmeticComponent::RefreshDetail()
{
	const APlayerController* PC = GetWorld()->GetFirstPlayerController();
	USkeletalMeshComponent* Body = Char()->GetMesh();
	if (!PC->PlayerCameraManager || !Body || !Body->GetSkeletalMeshAsset()) return;
	const bool bOwn = PC->GetViewTarget() == GetOwner();
	const UCRules::EOutfitDetail Want = bOwn ? UCRules::EOutfitDetail::Full : UCRules::OutfitDetail(FVector::Dist(PC->PlayerCameraManager->GetCameraLocation(), GetOwner()->GetActorLocation()), Detail);
	if (Want != Detail)
	{
		Detail = Want;
		if (Detail == UCRules::EOutfitDetail::Merged) BuildMerged(); else { DropMerged(); RefreshParts(); }
	}
	const bool bCloth = UCRules::UseCloth(Scalability::GetQualityLevels().EffectsQuality, Detail, PLATFORM_ANDROID || PLATFORM_IOS);
	for (USkeletalMeshComponent* C : SlotComps) if (C && C->bDisableClothSimulation == bCloth) { C->bDisableClothSimulation = !bCloth; C->RecreateClothingActors(); }
	// The hidden body still drives the merged mesh, so it must keep animating while that one is on screen.
	if (Merged) Body->VisibilityBasedAnimTickOption = Merged->WasRecentlyRendered(0.5f) ? EVisibilityBasedAnimTickOption::AlwaysTickPose : EVisibilityBasedAnimTickOption::OnlyTickMontagesWhenNotRendered;
}
void UUCCosmeticComponent::BuildMerged()
{
	// One mesh for body and clothes: fewer draw calls far away. Sources need "Allow CPU Access"; without it the separate parts simply stay.
	USkeletalMeshComponent* Body = Char()->GetMesh();
	TArray<USkeletalMesh*> Parts = {Body->GetSkeletalMeshAsset()};
	for (int32 i = 0; i < SlotComps.Num(); ++i) if (SlotComps[i] && SlotComps[i]->GetSkeletalMeshAsset() && SlotComps[i]->IsVisible() && SlotComps[i]->LeaderPoseComponent.IsValid()) Parts.Add(SlotComps[i]->GetSkeletalMeshAsset());
	if (Parts.Num() < 2) return;
	for (const USkeletalMesh* P : Parts) { const FSkeletalMeshLODInfo* L = P->GetLODInfo(0); if (!L || !L->bAllowCPUAccess) return; }
	uint32 Hash = 0; for (const USkeletalMesh* P : Parts) Hash = HashCombine(Hash, GetTypeHash(P));
	static TMap<uint32, TWeakObjectPtr<USkeletalMesh>> Cache;   // players in the same outfit share one mesh
	USkeletalMesh* M = Cache.FindRef(Hash).Get();
	if (!M)
	{
		M = NewObject<USkeletalMesh>(GetTransientPackage());
		M->SetSkeleton(Parts[0]->GetSkeleton());
		FSkeletalMeshMerge Merge(M, Parts, {}, 2);   // drop the two nearest LODs
		if (!Merge.DoMerge()) { UE_LOG(LogUCCosmetics, Warning, TEXT("Mesh merge failed for %d parts"), Parts.Num()); return; }
		Cache.Add(Hash, M);
	}
	Merged = NewObject<USkeletalMeshComponent>(Char());
	Merged->SetupAttachment(Body);
	Merged->SetSkeletalMesh(M);
	Merged->SetLeaderPoseComponent(Body);
	Merged->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Merged->RegisterComponent();
	ApplyAppearance(Merged, Appearance.ToRules(), false);
	Body->SetVisibility(false);
	for (USkeletalMeshComponent* C : SlotComps) if (C && C->LeaderPoseComponent.IsValid()) C->SetVisibility(false);
}
void UUCCosmeticComponent::DropMerged()
{
	if (!Merged) return;
	Merged->DestroyComponent(); Merged = nullptr;
	Char()->GetMesh()->SetVisibility(true);
	Char()->GetMesh()->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::OnlyTickMontagesWhenNotRendered;
	for (USkeletalMeshComponent* C : SlotComps) if (C) C->SetVisibility(true);   // RefreshParts hides covered ones again
}
