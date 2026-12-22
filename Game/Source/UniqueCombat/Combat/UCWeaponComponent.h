// UNIQUE COMBAT - Phases 08, 14, 24. Guns, close combat and throwing.
// AUTHORITY ROLE: the owning client predicts sound, recoil, tracers and ammunition and sends "I fired there, at this moment". The SERVER checks rate, ammunition, state and place,
// makes the spread from its own seed, rewinds other players to what the shooter saw, and alone deals damage.
#pragma once
#include "CoreMinimal.h"
#include "Combat/UCThrown.h"
#include "Components/ActorComponent.h"
#include "Engine/NetSerialization.h"
#include "Rules/LagComp.h"
#include "Rules/Melee.h"
#include "Rules/Net.h"
#include "Rules/Weapon.h"
#include "UCWeaponComponent.generated.h"
class AUCCharacter; class UUCInventoryComponent; class UUCWeaponPresentation;
struct FUCItemDef; struct FUCSlot;
enum class EUCWeaponEvent : uint8 { Fire, Swing, Throw };
/** Everything another client needs to draw a shot. Pellets are made again from the seed, so ten pellets cost no more than one. */
USTRUCT()
struct FUCWeaponEvent
{
	GENERATED_BODY()
	UPROPERTY() uint8 Type = 0;
	UPROPERTY() int32 Item = 0;
	UPROPERTY() FVector_NetQuantize From;
	UPROPERTY() FVector_NetQuantizeNormal Dir;
	UPROPERTY() uint32 Seed = 0;
	/** Cone in 1/100 degree. */
	UPROPERTY() uint16 Spread = 0;
};
UCLASS()
class UNIQUECOMBAT_API UUCWeaponComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCWeaponComponent();
	static constexpr double MaxRewind = 0.2;
	/** How much later than the server's last word other players are drawn. */
	static constexpr double DrawDelay = 0.05;
	/** Optional rule: being hit stops a reload. Off: losing a fight to the reload timer is enough. */
	UPROPERTY(EditDefaultsOnly, Category="Weapon") bool bDamageStopsReload = false;

	void SetTrigger(bool bHeld);
	/** Reloads, or sets off placed charges while one is held. */
	void Reload();
	UFUNCTION(Server, Reliable) void ServerReload();
	/** Shot: counts up by one per shot; a gap or a repeat is refused. ClientTime: the client's copy of the server clock. */
	UFUNCTION(Server, Reliable) void ServerFire(FVector_NetQuantize10 Origin, FVector_NetQuantizeNormal Dir, double ClientTime, uint16 Shot);
	UFUNCTION(Server, Reliable) void ServerSwing(FVector_NetQuantizeNormal Dir, double ClientTime, float ChargeHeld);
	UFUNCTION(Server, Reliable) void ServerThrow(bool bRelease, FVector_NetQuantize10 Origin, FVector_NetQuantizeNormal Dir, uint16 Shot);
	UFUNCTION(Server, Reliable) void ServerDetonate();
	UFUNCTION(NetMulticast, Unreliable) void MulticastEvent(const FUCWeaponEvent& Event);
	UFUNCTION(Client, Unreliable) void ClientHitConfirm(bool bHead, bool bShieldBroke, bool bEliminated, uint16 Damage);
	/** SERVER. Hit marker for the owner. */
	void ReportHit(const AActor& Victim, bool bHead, float Damage);

	UPROPERTY(Replicated, BlueprintReadOnly) bool bReloading = false;
	/** UCRules::EWeaponPhase, for animation and sound on every machine. */
	UPROPERTY(ReplicatedUsing=OnRep_Phase, BlueprintReadOnly) uint8 Phase = 0;

	// For the HUD.
	double LastHitTime = -10.0; bool bLastHitHead = false, bLastHitShield = false, bLastHitElimination = false; int32 LastHitDamage = 0;
	float GetSpreadDeg() const;
	/** Rounds in the weapon, with this client's own unanswered shots already taken off. */
	int32 GetShownAmmo() const;
	/** 0 to 1 while a throwable is held ready or a swing is charged. */
	float GetHoldProgress() const;
	/** Points of the throw preview. Empty when nothing is held ready. */
	TArray<FVector> GetThrowArc() const;
	/** Not in the sky, on a ladder, on a ledge, in water, at the wheel, stunned or gone. */
	bool CanUse(const FUCItemDef& D) const;
	/** SERVER. Counted for review. */
	const UCRules::FSuspicion& GetSuspicion() const { return Odd; }
	/** Place and direction of a shot, from the eyes toward what the crosshair covers. */
	FVector AimPoint(FVector& OutEye) const;

	virtual void BeginPlay() override;
	virtual void TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UFUNCTION() void OnRep_Phase();
	void ActiveChanged();
	void TickLocal(const FUCItemDef* D, double Now, float Dt);
	void TickServer(const FUCItemDef* D, double Now);
	void FireLocal(const FUCItemDef& D, double At, const UCRules::FWeaponState& Before);
	void SwingLocal(const FUCItemDef& D, double Now);
	void ReleaseThrow(const FUCItemDef& D);
	void RecordBody(double Now);
	void StepSwing(double Now);
	double ServerClock() const;
	float Rtt() const;
	UCRules::FAimContext AimContext(float Ads) const;
	int32 LoadedAmmo() const;
	uint8 Rarity() const;
	FUCThrowStart MakeThrow(const FUCItemDef& D, const FVector& Eye, const FVector& Dir, float Fuse, uint16 Shot, double Time) const;
	struct FBodyTrace { AUCCharacter* Who = nullptr; FVector At = FVector::ZeroVector; UCRules::EHitZone Zone = UCRules::EHitZone::Body; double Distance = 0.0; };
	/** SERVER. Nearest body along the line at a past moment. */
	FBodyTrace TraceBodies(const FVector& From, const FVector& Dir, double Length, double View) const;

	UPROPERTY(Transient) TObjectPtr<AUCCharacter> Char;
	UPROPERTY(Transient) TObjectPtr<UUCInventoryComponent> Inv;
	UPROPERTY(Transient) TObjectPtr<UUCWeaponPresentation> Show;
	/** OWNER ONLY. Start of this life's random numbers; the shot number does the rest. */
	UPROPERTY(Replicated) uint32 FireSeed = 0;
	/** OWNER ONLY. The last shot the server has dealt with, fired or refused. */
	UPROPERTY(Replicated) uint16 AckedShot = 0;

	UCRules::FWeaponState Server, Local;
	UCRules::FTrigger Trigger;
	UCRules::FRecoil Recoil;
	UCRules::FMeleeState Melee, LocalMelee;
	UCRules::FBodyHistory History;
	UCRules::FTokenBucket FireLimit{24, 30}, ActionLimit{8, 8};
	UCRules::FSuspicion Odd;
	TArray<TWeakObjectPtr<AUCThrown>> Placed;   // mines, traps and charges of this player
	FVector SwingDir = FVector::ForwardVector; double SwingView = 0.0; bool bSwingWorld = true;
	double ThrowHeldSince = -1.0, LocalHold = -1.0, NextDryClick = 0.0;
	float ServerAds = 0.f, LocalAds = 0.f, LastPitch = 0.f;
	int32 LocalItem = INDEX_NONE, LocalSlot = -99;
	uint16 SentShot = 0;
	bool bHeldTrigger = false, bStowed = false;
};
