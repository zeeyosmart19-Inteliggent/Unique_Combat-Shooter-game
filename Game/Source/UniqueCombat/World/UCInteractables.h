// UNIQUE COMBAT - Phase 07. Doors, lifts, breakables, glass and the dial puzzle. SERVER decides; clients show the replicated state.
#pragma once
#include "CoreMinimal.h"
#include "Core/UCInteractable.h"
#include "Rules/Interact.h"
#include "Rules/Layout.h"
#include "UCInteractables.generated.h"
class UStaticMeshComponent; class UTextRenderComponent; class UInstancedStaticMeshComponent;

/** Swing, double, garage and sliding doors. Origin: bottom middle of the opening, walking direction along X. */
UCLASS()
class UNIQUECOMBAT_API AUCDoor : public AActor, public IUCInteractable
{
	GENERATED_BODY()
public:
	AUCDoor();
	/** Before FinishSpawning. Kind: 0 single, 1 double, 2 garage, 3 sliding. */
	UPROPERTY(EditAnywhere, Replicated, Category="Door") uint8 Kind = 0;
	UPROPERTY(EditAnywhere, Replicated, Category="Door") FVector2D Opening = FVector2D(120.f, 230.f);
	/** Seconds until it closes by itself. 0: never. */
	UPROPERTY(EditAnywhere, Category="Door") float AutoClose = 0.f;
	UPROPERTY(EditAnywhere, Category="Door") bool bStartLocked = false;
	/** SERVER. */
	void Unlock() { Rules.bLocked = false; bLocked = false; }
	virtual void ServerInteract(APawn* User) override;
	virtual FText GetPrompt() const override;
	virtual FVector GetInteractPoint() const override { return GetActorLocation() + FVector(0, 0, 110); }
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	void Publish();
	void TryAutoClose();
	UPROPERTY(ReplicatedUsing=OnRep_State) uint8 State = 0;   // UCRules::EDoor
	UPROPERTY(Replicated) bool bLocked = false;
	UFUNCTION() void OnRep_State();
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Leaf[2];
	UCRules::FDoorRules Rules;
	float Shown = 0.f;
	FTimerHandle CloseTimer;
};

/** Lift car. Its height is a function of server time, so nothing is sent while it moves. */
UCLASS()
class UNIQUECOMBAT_API AUCElevator : public AActor, public IUCInteractable
{
	GENERATED_BODY()
public:
	AUCElevator();
	UPROPERTY(Replicated) uint8 Stops = 2;
	UPROPERTY(Replicated) float Storey = 300.f;
	virtual void ServerInteract(APawn* User) override;
	virtual FText GetPrompt() const override;
	virtual FVector GetInteractPoint() const override;
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	double Now() const;
	UPROPERTY(Replicated) uint8 From = 0;
	UPROPERTY(Replicated) uint8 To = 0;
	UPROPERTY(Replicated) double TripStart = 0.0;
	double BaseZ = 0.0;
	UCRules::FLift Lift;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Car;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Back;
};

/** Crate, pallet, vending machine, locker or barrel that breaks. A barrel explodes. */
UCLASS()
class UNIQUECOMBAT_API AUCBreakable : public AActor
{
	GENERATED_BODY()
public:
	AUCBreakable();
	/** 0 wooden crate, 1 fuel barrel, 2 pallet. */
	UPROPERTY(EditAnywhere, Replicated, Category="Break") uint8 Kind = 0;
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	float Hp = 60.f;
	bool bGone = false;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Mesh;
};

/** One dial of the vault puzzle. */
UCLASS()
class UNIQUECOMBAT_API AUCDial : public AActor, public IUCInteractable
{
	GENERATED_BODY()
public:
	AUCDial();
	UPROPERTY(Replicated) TObjectPtr<class AUCSecretDoor> Door;
	UPROPERTY(Replicated) uint8 Index = 0;
	UPROPERTY(ReplicatedUsing=OnRep_Symbol) uint8 Symbol = 0;
	UFUNCTION() void OnRep_Symbol();
	virtual void ServerInteract(APawn* User) override;
	virtual FText GetPrompt() const override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Plate;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UTextRenderComponent> Text;
};

/** A painted symbol somewhere in the tunnels. Players nearby receive it; others never do. */
UCLASS()
class UNIQUECOMBAT_API AUCClue : public AActor
{
	GENERATED_BODY()
public:
	AUCClue();
	UPROPERTY(ReplicatedUsing=OnRep_Clue) uint8 Symbol = 0;
	UPROPERTY(ReplicatedUsing=OnRep_Clue) uint8 Index = 0;
	UFUNCTION() void OnRep_Clue();
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UPROPERTY(VisibleAnywhere) TObjectPtr<UTextRenderComponent> Text;
};

/** Wall that slides down when all three dials are right. The answer exists on the server only. */
UCLASS()
class UNIQUECOMBAT_API AUCSecretDoor : public AActor
{
	GENERATED_BODY()
public:
	AUCSecretDoor();
	UPROPERTY(EditAnywhere, Replicated, Category="Door") FVector Size = FVector(30, 400, 450);
	/** SERVER. Picks an answer and returns it, for the clues. */
	std::array<uint8, 3> Reset(uint32 Seed);
	void Turn(AUCDial& Dial, APawn* By);
	bool IsOpen() const { return bOpen; }
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UPROPERTY(Replicated) bool bOpen = false;
	float Down = 0.f;
	UCRules::FDials Dials;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Wall;
};

/** All window panes of the map in one actor: one number per broken pane instead of thousands of actors. */
UCLASS()
class UNIQUECOMBAT_API AUCGlassField : public AActor
{
	GENERATED_BODY()
public:
	AUCGlassField();
	/** Same order on every machine. */
	void AddPane(const FTransform& T);
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UPROPERTY(ReplicatedUsing=OnRep_Broken) TArray<uint16> Broken;
	UFUNCTION() void OnRep_Broken();
	int32 Applied = 0;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UInstancedStaticMeshComponent> Panes;
};
