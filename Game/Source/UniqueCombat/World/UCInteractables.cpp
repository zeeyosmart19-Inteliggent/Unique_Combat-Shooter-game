#include "World/UCInteractables.h"
#include "Audio/UCFeedback.h"
#include "Combat/UCBlast.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "Engine/DamageEvents.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/GameStateBase.h"
#include "GameFramework/Pawn.h"
#include "Inventory/UCInventoryComponent.h"
#include "Net/UnrealNetwork.h"
#include "TimerManager.h"
#include "UObject/ConstructorHelpers.h"
#define LOCTEXT_NAMESPACE "UCInteractables"
using UCRules::EDoor;

static UStaticMesh* CubeMesh() { static ConstructorHelpers::FObjectFinder<UStaticMesh> M(TEXT("/Engine/BasicShapes/Cube.Cube")); return M.Object; }
static UStaticMesh* DrumMesh() { static ConstructorHelpers::FObjectFinder<UStaticMesh> M(TEXT("/Engine/BasicShapes/Cylinder.Cylinder")); return M.Object; }

AUCDoor::AUCDoor()
{
	bReplicates = true; NetDormancy = DORM_DormantAll; SetNetCullDistanceSquared(FMath::Square(15000.f));
	PrimaryActorTick.bCanEverTick = true; PrimaryActorTick.bStartWithTickEnabled = false;
	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));
	for (int32 i = 0; i < 2; ++i) { Leaf[i] = CreateDefaultSubobject<UStaticMeshComponent>(i ? TEXT("LeafB") : TEXT("LeafA")); Leaf[i]->SetupAttachment(RootComponent); Leaf[i]->SetStaticMesh(CubeMesh()); Leaf[i]->SetMobility(EComponentMobility::Movable); }
}
void AUCDoor::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME_CONDITION(AUCDoor, Kind, COND_InitialOnly); DOREPLIFETIME_CONDITION(AUCDoor, Opening, COND_InitialOnly); DOREPLIFETIME(AUCDoor, State); DOREPLIFETIME(AUCDoor, bLocked);
}
void AUCDoor::BeginPlay() { Super::BeginPlay(); if (HasAuthority()) { Rules.bLocked = bLocked = bStartLocked; Rules.Hp = Kind == 2 ? 400.f : 150.f; } Leaf[1]->SetVisibility(Kind == 1); Leaf[1]->SetCollisionEnabled(Kind == 1 ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision); Shown = -10.f; OnRep_State(); }
void AUCDoor::ServerInteract(APawn* User)
{
	const bool bFront = FVector::DotProduct(GetActorForwardVector(), User->GetActorLocation() - GetActorLocation()) >= 0;
	if (Rules.Use(bFront, false, GetWorld()->GetTimeSeconds())) Publish();
}
void AUCDoor::Publish()
{
	State = static_cast<uint8>(Rules.State); bLocked = Rules.bLocked; FlushNetDormancy(); OnRep_State();
	if (AutoClose > 0.f && Rules.State != EDoor::Closed) GetWorldTimerManager().SetTimer(CloseTimer, this, &AUCDoor::TryAutoClose, 1.f, true, AutoClose);
}
void AUCDoor::TryAutoClose()
{
	const bool bBlocked = GetWorld()->OverlapAnyTestByObjectType(GetActorLocation() + FVector(0, 0, Opening.Y / 2), GetActorQuat(), FCollisionObjectQueryParams(ECC_Pawn), FCollisionShape::MakeBox(FVector(60, Opening.X / 2, Opening.Y / 2)));
	if (Rules.AutoClose(GetWorld()->GetTimeSeconds(), AutoClose, bBlocked)) Publish();
	if (Rules.State == EDoor::Closed || Rules.State == EDoor::Gone) GetWorldTimerManager().ClearTimer(CloseTimer);
}
float AUCDoor::TakeDamage(float D, const FDamageEvent&, AController*, AActor*) { if (HasAuthority() && Rules.Damage(D)) Publish(); return D; }
void AUCDoor::OnRep_State()
{
	const EDoor S = static_cast<EDoor>(State);
	if (S == EDoor::Gone) { UCCue::Play(this, TEXT("Door_Break"), GetInteractPoint()); for (UStaticMeshComponent* L : Leaf) { L->SetVisibility(false); L->SetCollisionEnabled(ECollisionEnabled::NoCollision); } SetActorTickEnabled(false); return; }
	if (Shown > -5.f) UCCue::Play(this, S == EDoor::Closed ? TEXT("Door_Close") : TEXT("Door_Open"), GetInteractPoint());
	SetActorTickEnabled(true);
}
void AUCDoor::Tick(float Dt)
{
	Super::Tick(Dt);
	const EDoor S = static_cast<EDoor>(State);
	const float Goal = S == EDoor::Front ? 1.f : S == EDoor::Back ? -1.f : 0.f;
	Shown = Shown < -5.f ? Goal : FMath::FInterpConstantTo(Shown, Goal, Dt, Kind == 2 ? 1.2f : 4.f);
	const double W = Opening.X, H = Opening.Y;
	if (Kind == 2) { const double Up = FMath::Abs(Shown) * (H - 25); Leaf[0]->SetRelativeLocationAndRotation(FVector(0, 0, H / 2 + Up / 2), FRotator::ZeroRotator); Leaf[0]->SetRelativeScale3D(FVector(.08, W / 100, (H - Up) / 100)); }   // rolls up
	else if (Kind == 3) { Leaf[0]->SetRelativeLocation(FVector(0, FMath::Abs(Shown) * (W - 10), H / 2)); Leaf[0]->SetRelativeScale3D(FVector(.06, W / 100, H / 100)); }
	else for (int32 i = 0; i < (Kind == 1 ? 2 : 1); ++i)
	{
		const double Part = Kind == 1 ? W / 2 : W, Side = i ? -1 : 1; const FVector Hinge(0, -Side * W / 2, 0); const FQuat Q = FRotator(0, -95.0 * Side * Shown, 0).Quaternion();
		Leaf[i]->SetRelativeLocationAndRotation(Hinge + Q.RotateVector(FVector(0, Side * Part / 2, H / 2)), Q); Leaf[i]->SetRelativeScale3D(FVector(.06, Part / 100, H / 100));
	}
	if (Shown == Goal) SetActorTickEnabled(false);
}
FText AUCDoor::GetPrompt() const { const EDoor S = static_cast<EDoor>(State); return S == EDoor::Gone ? FText::GetEmpty() : bLocked ? LOCTEXT("Locked", "Locked") : S == EDoor::Closed ? LOCTEXT("Open", "Open door") : LOCTEXT("Close", "Close door"); }

AUCElevator::AUCElevator()
{
	bReplicates = true; SetNetCullDistanceSquared(FMath::Square(15000.f)); PrimaryActorTick.bCanEverTick = true;
	Car = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Car")); SetRootComponent(Car); Car->SetStaticMesh(CubeMesh()); Car->SetMobility(EComponentMobility::Movable); Car->SetWorldScale3D(FVector(3.5, 3.5, .16));
	Back = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Back")); Back->SetupAttachment(Car); Back->SetUsingAbsoluteScale(true); Back->SetStaticMesh(CubeMesh()); Back->SetRelativeLocation(FVector(0, 48, 780)); Back->SetRelativeScale3D(FVector(3.5, .06, 2.4));
}
void AUCElevator::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME_CONDITION(AUCElevator, Stops, COND_InitialOnly); DOREPLIFETIME_CONDITION(AUCElevator, Storey, COND_InitialOnly); DOREPLIFETIME(AUCElevator, From); DOREPLIFETIME(AUCElevator, To); DOREPLIFETIME(AUCElevator, TripStart); }
double AUCElevator::Now() const { const AGameStateBase* G = GetWorld()->GetGameState(); return G ? G->GetServerWorldTimeSeconds() : GetWorld()->GetTimeSeconds(); }
void AUCElevator::BeginPlay() { Super::BeginPlay(); BaseZ = GetActorLocation().Z; if (!HasAuthority()) BaseZ = 0.0; Lift.Stops = Stops; Lift.Storey = Storey; }
FVector AUCElevator::GetInteractPoint() const
{
	// Call buttons are on every floor: use the height of whoever is asking, inside the shaft height.
	const APlayerController* PC = GetWorld()->GetFirstPlayerController(); const double Z = !HasAuthority() && PC && PC->GetPawn() ? PC->GetPawn()->GetActorLocation().Z : GetActorLocation().Z + 100.0;
	return FVector(GetActorLocation().X, GetActorLocation().Y, FMath::Clamp(Z, BaseZ, BaseZ + Stops * Storey));
}
void AUCElevator::ServerInteract(APawn* User)
{
	const int32 Floor = FMath::Clamp(FMath::FloorToInt((User->GetActorLocation().Z - BaseZ) / Storey), 0, Stops - 1);
	const bool bInside = FVector::Dist2D(User->GetActorLocation(), GetActorLocation()) < 190.0 && FMath::Abs(User->GetActorLocation().Z - GetActorLocation().Z) < 250.0;
	Lift.Call(bInside ? (Lift.At + 1) % Stops : Floor);   // inside: one floor up, from the top back to the ground
}
void AUCElevator::Tick(float Dt)
{
	Super::Tick(Dt);
	if (HasAuthority()) { const bool bNew = Lift.Step(Now()); if (bNew || From != Lift.At || To != Lift.To) { From = Lift.At; To = Lift.To; TripStart = Lift.Start; } if (bNew) ForceNetUpdate(); }
	else { if (BaseZ == 0.0 && GetActorLocation().Z != 0.0) BaseZ = GetActorLocation().Z - From * Storey; Lift.Stops = Stops; Lift.Storey = Storey; Lift.At = From; Lift.To = To; Lift.Start = TripStart; }
	FVector At = GetActorLocation(); const double Z = BaseZ + Lift.Height(Now());
	if (!FMath::IsNearlyEqual(At.Z, Z, 0.01)) { At.Z = Z; SetActorLocation(At); }   // riders follow through based movement
}
FText AUCElevator::GetPrompt() const { return LOCTEXT("Lift", "Use lift"); }

AUCBreakable::AUCBreakable() { bReplicates = true; NetDormancy = DORM_DormantAll; SetNetCullDistanceSquared(FMath::Square(15000.f)); Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh")); SetRootComponent(Mesh); Mesh->SetStaticMesh(CubeMesh()); DrumMesh(); }
void AUCBreakable::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME_CONDITION(AUCBreakable, Kind, COND_InitialOnly); }
void AUCBreakable::BeginPlay() { Super::BeginPlay(); Hp = Kind == 0 ? 80.f : Kind == 1 ? 45.f : 50.f; if (Kind == 1) Mesh->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"))); Mesh->SetWorldScale3D(Kind == 0 ? FVector(1) : Kind == 1 ? FVector(.6, .6, .95) : FVector(1.2, 1, .5)); }
void AUCBreakable::EndPlay(const EEndPlayReason::Type Reason) { if (Reason == EEndPlayReason::Destroyed) UCCue::Play(this, Kind == 1 ? TEXT("Explosion_Barrel") : TEXT("Crate_Break"), GetActorLocation()); Super::EndPlay(Reason); }
float AUCBreakable::TakeDamage(float D, const FDamageEvent&, AController* By, AActor*)
{
	if (!HasAuthority() || bGone || D <= 0.f) return 0.f;
	if ((Hp -= D) > 0.f) return D;
	bGone = true;
	if (Kind == 1) { UCRules::FBlast B; B.Damage = 60.f; B.Inner = 150.f; B.Outer = 450.f; B.Structure = 2.f; UCBlast::Explode(this, GetActorLocation() + FVector(0, 0, 40), B, By, 0); }
	Destroy();
	return D;
}

static FString Glyph(uint8 S) { static const TCHAR* G[] = {TEXT("I"), TEXT("V"), TEXT("X"), TEXT("O"), TEXT("T"), TEXT("H"), TEXT("A"), TEXT("Z")}; return G[S % 8]; }
static UTextRenderComponent* MakeText(AActor& A, float Size) { UTextRenderComponent* T = A.CreateDefaultSubobject<UTextRenderComponent>(TEXT("Text")); T->SetupAttachment(A.GetRootComponent()); T->SetHorizontalAlignment(EHTA_Center); T->SetVerticalAlignment(EVRTA_TextCenter); T->SetWorldSize(Size); T->SetTextRenderColor(FColor(255, 210, 120)); return T; }
AUCDial::AUCDial() { bReplicates = true; SetNetCullDistanceSquared(FMath::Square(6000.f)); Plate = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Plate")); SetRootComponent(Plate); Plate->SetStaticMesh(CubeMesh()); Plate->SetWorldScale3D(FVector(.1, .5, .5)); Text = MakeText(*this, 40.f); Text->SetUsingAbsoluteScale(true); Text->SetRelativeLocation(FVector(60, 0, 0)); }
void AUCDial::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCDial, Door); DOREPLIFETIME_CONDITION(AUCDial, Index, COND_InitialOnly); DOREPLIFETIME(AUCDial, Symbol); }
void AUCDial::OnRep_Symbol() { Text->SetText(FText::FromString(Glyph(Symbol))); }
void AUCDial::ServerInteract(APawn* User) { if (Door) Door->Turn(*this, User); }
FText AUCDial::GetPrompt() const { return Door && !Door->IsOpen() ? LOCTEXT("Dial", "Turn dial") : FText::GetEmpty(); }
AUCClue::AUCClue() { bReplicates = true; SetNetCullDistanceSquared(FMath::Square(1500.f)); SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root"))); Text = MakeText(*this, 70.f); }
void AUCClue::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCClue, Symbol); DOREPLIFETIME(AUCClue, Index); }
void AUCClue::OnRep_Clue() { Text->SetText(FText::FromString(FString::ChrN(Index + 1, TEXT('.')) + TEXT(" ") + Glyph(Symbol))); }   // dots tell which dial

AUCSecretDoor::AUCSecretDoor() { bReplicates = true; SetNetCullDistanceSquared(FMath::Square(8000.f)); PrimaryActorTick.bCanEverTick = true; SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root"))); Wall = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Wall")); Wall->SetupAttachment(RootComponent); Wall->SetStaticMesh(CubeMesh()); Wall->SetMobility(EComponentMobility::Movable); }
void AUCSecretDoor::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME_CONDITION(AUCSecretDoor, Size, COND_InitialOnly); DOREPLIFETIME(AUCSecretDoor, bOpen); }
void AUCSecretDoor::BeginPlay() { Super::BeginPlay(); Wall->SetRelativeScale3D(Size / 100.0); Wall->SetRelativeLocation(FVector(0, 0, Size.Z / 2)); }
std::array<uint8, 3> AUCSecretDoor::Reset(uint32 Seed) { Dials.Reset(Seed ? Seed : 1u); return Dials.Answer; }
void AUCSecretDoor::Turn(AUCDial& D, APawn*) { if (!Dials.Turn(D.Index)) return; D.Symbol = Dials.Now[D.Index]; D.OnRep_Symbol(); if (Dials.bSolved) { bOpen = true; ForceNetUpdate(); } }
void AUCSecretDoor::Tick(float Dt) { Super::Tick(Dt); if (!bOpen || Down >= 1.f) return; if (Down == 0.f) UCCue::Play(this, TEXT("Vault_Open"), GetActorLocation()); Down = FMath::Min(1.f, Down + Dt / 3.f); Wall->SetRelativeLocation(FVector(0, 0, Size.Z * (.5 - 1.02 * Down))); if (Down >= 1.f) SetActorTickEnabled(false); }

AUCGlassField::AUCGlassField()
{
	bReplicates = true; bAlwaysRelevant = true; SetNetUpdateFrequency(10.f);
	Panes = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("Panes")); SetRootComponent(Panes); Panes->SetStaticMesh(CubeMesh()); Panes->SetMobility(EComponentMobility::Movable); Panes->SetCollisionProfileName(TEXT("BlockAll")); Panes->SetCollisionResponseToChannel(ECC_Camera, ECR_Ignore); Panes->SetCastShadow(false);
}
void AUCGlassField::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCGlassField, Broken); }
void AUCGlassField::AddPane(const FTransform& T) { if (Panes->GetInstanceCount() < MAX_uint16) Panes->AddInstance(T, true); }
float AUCGlassField::TakeDamage(float D, const FDamageEvent& E, AController*, AActor*)
{
	if (!HasAuthority() || !E.IsOfType(FPointDamageEvent::ClassID)) return 0.f;   // explosions reach panes one by one through UCBlast
	const int32 i = static_cast<const FPointDamageEvent&>(E).HitInfo.Item;
	if (i < 0 || i >= Panes->GetInstanceCount() || Broken.Contains(static_cast<uint16>(i))) return 0.f;
	Broken.Add(static_cast<uint16>(i)); OnRep_Broken();
	return D;
}
void AUCGlassField::OnRep_Broken()
{
	for (; Applied < Broken.Num(); ++Applied)
	{
		FTransform T; if (!Panes->GetInstanceTransform(Broken[Applied], T, true)) return;   // not built yet: the island calls again
		UCCue::Play(this, TEXT("Glass_Break"), T.GetLocation(), T.Rotator(), 1.f, 6000.f);
		T.SetScale3D(FVector(KINDA_SMALL_NUMBER)); T.SetLocation(T.GetLocation() - FVector(0, 0, 100000)); Panes->UpdateInstanceTransform(Broken[Applied], T, true, true, true);
	}
}
#undef LOCTEXT_NAMESPACE
