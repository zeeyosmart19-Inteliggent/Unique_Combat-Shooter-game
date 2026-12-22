// UNIQUE COMBAT - Phase 04. Character creator: works with no widget assets, or as the parent of WBP_CharacterCreator.
// AUTHORITY ROLE: CLIENT only. It sends one finished appearance; the backend and the game server check every byte again.
#pragma once
#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "GameFramework/Actor.h"
#include "Rules/Appearance.h"
#include "UCCharacterCreator.generated.h"
class UCameraComponent; class UPanelWidget; class USkeletalMeshComponent; class USlider; class UTextBlock; class UUCCharacterCreator;

/** The body in front of the camera. Local only, never replicated. */
UCLASS()
class UNIQUECOMBAT_API AUCCreatorStage : public AActor
{
	GENERATED_BODY()
public:
	AUCCreatorStage();
	UPROPERTY(EditAnywhere, Category="UC") TArray<TSoftObjectPtr<USkeletalMesh>> Bodies;
	void Show(const UCRules::FAppearance& A);
	/** Slider group the camera should look at: jaw, cheeks, nose, eyes, brows, mouth, ears, body. */
	void Focus(FName Group);
	void Turn(float Degrees) { Yaw += Degrees; }
	virtual void Tick(float Dt) override;
private:
	void Part(TObjectPtr<USkeletalMeshComponent>& Comp, FName Asset);
	UPROPERTY(VisibleAnywhere) TObjectPtr<USkeletalMeshComponent> Body;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> Camera;
	UPROPERTY(Transient) TObjectPtr<USkeletalMeshComponent> Hair;
	UPROPERTY(Transient) TObjectPtr<USkeletalMeshComponent> Beard;
	UCRules::FAppearance Shown;
	FVector CameraGoal = FVector(300, 0, 100);
	float Yaw = 0.f;
};

/** One line of the creator: a label and a slider. */
UCLASS()
class UNIQUECOMBAT_API UUCCreatorRow : public UObject
{
	GENERATED_BODY()
public:
	void Build(UUCCharacterCreator* InOwner, UPanelWidget* Into, int32 InIndex, bool bInLook, const FText& Label, int32 Options);
	void Read(const UCRules::FAppearance& A);
private:
	UFUNCTION() void Changed(float V);
	UFUNCTION() void Released();
	UFUNCTION() void Grabbed();
	UPROPERTY() TObjectPtr<UUCCharacterCreator> Owner;
	UPROPERTY() TObjectPtr<USlider> Slider;
	int32 Index = 0, Options = 0;
	bool bLook = false;
};

UCLASS()
class UNIQUECOMBAT_API UUCCharacterCreator : public UUserWidget
{
	GENERATED_BODY()
public:
	/** Opens the screen: places the stage, takes the camera and pushes the UI input context. */
	static UUCCharacterCreator* Open(class AUCPlayerController* PC);
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void Close();

	/** 0 to 1 across the slider's safe range. Preview only until CommitChange. */
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void SetFace(int32 Slider, float Alpha);
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void SetLook(int32 Look, int32 Value);
	UFUNCTION(BlueprintPure, Category="UC|Creator") float GetFace(int32 Slider) const;
	/** Ends one change, so undo steps back over whole drags. */
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void CommitChange();
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void ApplyPreset(int32 Preset);
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void Randomise();
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void Undo();
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void Redo();
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void ResetAll();
	/** Keeps it on this device and sends it to the profile and to the current server. */
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void Save();
	UFUNCTION(BlueprintCallable, Category="UC|Creator") void Focus(FName Group);
	const UCRules::FAppearance& GetWorking() const { return Working; }
	virtual TSharedRef<SWidget> RebuildWidget() override;
	virtual FReply NativeOnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event) override;
private:
	void Refresh();
	void AddButton(UPanelWidget* Into, const FText& Label, FName Function);
	UFUNCTION() void NextPreset();
	UPROPERTY(Transient) TArray<TObjectPtr<UUCCreatorRow>> Rows;
	UPROPERTY(Transient) TObjectPtr<AUCCreatorStage> Stage;
	UCRules::FAppearance Working;
	UCRules::FAppearanceHistory History;
	int32 Preset = -1;
};
