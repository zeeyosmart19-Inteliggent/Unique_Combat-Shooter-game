// UNIQUE COMBAT. Top-level pawn: assembles movement, health, inventory, weapon, building, interaction, cosmetics.
#pragma once
#include "CoreMinimal.h"
#include "Character/UCCharacter.h"
#include "Match/UCMatch.h"
#include <set>
#include <string>
#include "UCPlayerCharacter.generated.h"
class UUCHealthComponent; class UUCDownedComponent; class UUCInventoryComponent; class UUCWeaponComponent; class UUCWeaponPresentation; class UUCBuildComponent; class UUCInteractionComponent; class UUCCosmeticComponent; class UStaticMeshComponent;
UCLASS()
class UNIQUECOMBAT_API AUCPlayerCharacter : public AUCCharacter
{
	GENERATED_BODY()
public:
	AUCPlayerCharacter(const FObjectInitializer& OI);
	UPROPERTY(VisibleAnywhere) TObjectPtr<UUCHealthComponent> Health;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UUCDownedComponent> Downed;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UUCInventoryComponent> Inventory;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UUCWeaponComponent> Weapon;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UUCWeaponPresentation> WeaponShow;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UUCBuildComponent> Build;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UUCInteractionComponent> Interaction;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UUCCosmeticComponent> Cosmetics;
	/** Greybox body, hidden as soon as a real skeletal mesh is assigned. */
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> GreyboxBody;
	virtual bool HasGliderMesh() const override;
	virtual void PostInitializeComponents() override;
	virtual void SetupPlayerInputComponent(UInputComponent* PIC) override;
	virtual void Tick(float Dt) override;
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	void FirePressed();
	void FireReleased();
	/** Touch buttons, bit order: Jump, Crouch, Aim, Reload, Use, Build, Sprint. */
	void TouchAction(uint32 Pressed, uint32 Released);
private:
	void Reload();
	void Interact();
	void StepSlot(int32 Way);
	void StepPiece(int32 Way);
	void RefreshHeld();
	void SetBuildContext(bool bOn);
	void ShowDeath();
	/** Who holds the build context. Kept, because the controller has already left this pawn when it dies. */
	TWeakObjectPtr<AUCPlayerController> ContextOwner;
	bool bBuildContext = false, bPose = false, bSentPose = false;
};

/** Match mode using this pawn and HUD, and creating the greybox island when the map has none. */
UCLASS()
class UNIQUECOMBAT_API AUCGreyboxGameMode : public AUCMatchGameMode
{
	GENERATED_BODY()
public:
	AUCGreyboxGameMode();
	virtual void BeginPlay() override;
	/** With a backend configured, a valid one-time ticket is required to join. */
	virtual void PreLoginAsync(const FString& Options, const FString& Address, const FUniqueNetIdRepl& Id, const FOnPreLoginCompleteDelegate& Done) override;
	/** Puts the profile's face on every new pawn. */
	virtual void FinishRestartPlayer(AController* C, const FRotator& R) override;
	virtual FString InitNewPlayer(APlayerController* PC, const FUniqueNetIdRepl& Id, const FString& Options, const FString& Portal) override;
private:
	struct FTicket { FString PlayerId, Name, Appearance; int32 Party = INDEX_NONE; };
	void Heartbeat();
	static void ApplyFace(AController* C);
	void PostState(const TCHAR* State);
	void ReportResults();
	/** SIGTERM: send what is known, then tell the fleet this server is gone. */
	void HandleStopping();
	TMap<FString, FTicket> Accepted;
	std::set<std::string> SeenTickets;   // jti values accepted in this match: a join ticket works once
	FTimerHandle BeatTimer;
	bool bReported = false;
};
