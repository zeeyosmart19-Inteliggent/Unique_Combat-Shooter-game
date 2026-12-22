// UNIQUE COMBAT - Phase 04. Replicates what a character DOES (reload, hit, elimination), never montages.
// AUTHORITY ROLE: the SERVER starts every action from its own rules and timers. Clients choose a clip for it; a missing clip changes nothing.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Core/UCGameplayEnums.h"
#include "Engine/NetSerialization.h"
#include "Rules/Anim.h"
#include "Rules/Net.h"
#include "UCActionComponent.generated.h"
class ACharacter; class UAnimMontage; class USkeletalMeshComponent; class UUCAnimationSet;

USTRUCT()
struct FUCActionState
{
	GENERATED_BODY()
	UPROPERTY() uint8 Action = 0;     // EUCAction
	UPROPERTY() uint8 Count = 0;      // changes every time, so the same action twice still arrives
	UPROPERTY() uint8 Ticks = 0;      // server duration in 1/20 s, 0 = length of the clip
	UPROPERTY() uint8 Index = 0;      // which harvest swing or emote
};
USTRUCT()
struct FUCHitState
{
	GENERATED_BODY()
	UPROPERTY() uint8 Cue = 0;        // UCRules::PackHit
	UPROPERTY() uint8 Count = 0;
};
USTRUCT()
struct FUCDeathState
{
	GENERATED_BODY()
	UPROPERTY() bool bDead = false;
	UPROPERTY() uint8 Pose = 0;       // UCRules::EDeathPose
	UPROPERTY() FVector_NetQuantizeNormal Direction = FVector::ForwardVector;
	UPROPERTY() uint16 Impulse = 0;
};
DECLARE_MULTICAST_DELEGATE_OneParam(FUCOnAnimCue, EUCAnimCue);

UCLASS(ClassGroup=(UC), meta=(BlueprintSpawnableComponent))
class UNIQUECOMBAT_API UUCActionComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCActionComponent();
	UPROPERTY(EditDefaultsOnly, Category="UC|Animation") TObjectPtr<UUCAnimationSet> Set;

	/** SERVER. Seconds is the server's own timer; the clip is stretched to fit it. Returns false when a stronger action is running. */
	bool Start(EUCAction Action, float Seconds, uint8 Index = 0);
	/** OWNER. Plays at once; the server's copy of the same action is then not played twice. */
	void Predict(EUCAction Action, float Seconds, uint8 Index = 0);
	/** Any machine. Ends the running action if this event may interrupt it. The server's decision reaches everyone. */
	void Interrupt(UCRules::EInterrupt Why);
	/** SERVER, and the owner for its own shots. */
	void NotifyShot();
	/** SERVER. */
	void NotifyHit(const UCRules::FHitCue& Cue);
	/** SERVER. Plays the elimination everywhere and leaves the body behind. */
	void Die(UCRules::EDeathPose Pose, const FVector& Direction, float Impulse);
	/** Emotes: asks the server. Ownership of paid emotes is checked with the profile in the cosmetics phase. */
	UFUNCTION(Server, Reliable) void ServerEmote(uint8 Index);
	UCRules::FTokenBucket EmoteLimit{3, 0.5};

	UFUNCTION(BlueprintPure) bool IsDead() const { return Death.bDead; }
	UFUNCTION(BlueprintPure) EUCAction GetAction() const;
	UFUNCTION(BlueprintPure) EUCWeaponClass GetWeaponClass() const { return WeaponClass; }
	/** Held item changed. Links the pose layers, swaps the mesh in the hand and plays the equip action. */
	void SetHeld(int32 ItemId, EUCWeaponClass Class, float EquipSeconds = 0.25f);
	USkeletalMeshComponent* GetHeldMesh() const { return Held; }
	FSimpleMulticastDelegate OnDied;
	FUCOnAnimCue OnCue;
	void HandleCue(EUCAnimCue Cue);

	virtual void BeginPlay() override;
	virtual void TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UPROPERTY(ReplicatedUsing=OnRep_State) FUCActionState State;
	UPROPERTY(ReplicatedUsing=OnRep_Shots) uint8 Shots = 0;
	UPROPERTY(ReplicatedUsing=OnRep_Hit) FUCHitState Hit;
	UPROPERTY(ReplicatedUsing=OnRep_Death) FUCDeathState Death;
	UFUNCTION() void OnRep_State();
	UFUNCTION() void OnRep_Shots();
	UFUNCTION() void OnRep_Hit();
	UFUNCTION() void OnRep_Death();
	void Show(EUCAction Action, float Seconds, uint8 Index);
	void Hide();
	void PlayClip(UAnimMontage* Clip, float Seconds);
	void AttachHeld(bool bInHand);
	UPROPERTY(Transient) TObjectPtr<ACharacter> Char;
	UPROPERTY(Transient) TObjectPtr<USkeletalMeshComponent> Held;
	UPROPERTY(Transient) TObjectPtr<UAnimMontage> Playing;
	EUCWeaponClass WeaponClass = EUCWeaponClass::Unarmed;
	EUCAction Current = EUCAction::None, Predicted = EUCAction::None;
	double CurrentEnds = 0.0, PredictedUntil = 0.0;
	int32 HeldId = INDEX_NONE;
	bool bDeathShown = false;
};
