#include "UI/UCCharacterCreator.h"
#include "Blueprint/WidgetTree.h"
#include "Camera/CameraComponent.h"
#include "Character/UCInputConfig.h"
#include "Components/Border.h"
#include "Components/Button.h"
#include "Components/HorizontalBox.h"
#include "Components/ScrollBox.h"
#include "Components/SizeBox.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/Slider.h"
#include "Components/TextBlock.h"
#include "Core/UCClasses.h"
#include "Core/UCSettings.h"
#include "Cosmetics/UCCosmeticComponent.h"
#include "Engine/AssetManager.h"
#include "Engine/GameInstance.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "Online/UCBackend.h"
#define LOCTEXT_NAMESPACE "UCCreator"
using UCRules::ELook;

AUCCreatorStage::AUCCreatorStage()
{
	PrimaryActorTick.bCanEverTick = true;
	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));
	Body = CreateDefaultSubobject<USkeletalMeshComponent>(TEXT("Body"));
	Body->SetupAttachment(RootComponent);
	Body->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(RootComponent);
	Camera->SetFieldOfView(35.f);
}
void AUCCreatorStage::Part(TObjectPtr<USkeletalMeshComponent>& Comp, FName Asset)
{
	if (!Comp) { Comp = NewObject<USkeletalMeshComponent>(this); Comp->SetupAttachment(Body); Comp->SetLeaderPoseComponent(Body); Comp->RegisterComponent(); }
	Comp->SetSkeletalMesh(nullptr);
	if (Asset.IsNone()) return;
	TWeakObjectPtr<AUCCreatorStage> Weak(this); TWeakObjectPtr<USkeletalMeshComponent> Into(Comp);
	UAssetManager::Get().LoadPrimaryAsset(FPrimaryAssetId("Cosmetic", Asset), {}, FStreamableDelegate::CreateLambda([Weak, Into, Asset]()
	{
		const UUCCosmeticDefinition* D = Cast<UUCCosmeticDefinition>(UAssetManager::Get().GetPrimaryAssetObject(FPrimaryAssetId("Cosmetic", Asset)));
		if (!Weak.IsValid() || !Into.IsValid() || !D) return;
		Into->SetSkeletalMesh(D->Mesh.LoadSynchronous());   // menu screen: a short load is fine here
		UUCCosmeticComponent::ApplyAppearance(Into.Get(), Weak->Shown, true);
	}));
}
void AUCCreatorStage::Show(const UCRules::FAppearance& A)
{
	const bool bHair = A[ELook::HairStyle] != Shown[ELook::HairStyle] || !Hair, bBeard = A[ELook::FacialHair] != Shown[ELook::FacialHair] || !Beard;
	const bool bBody = Bodies.IsValidIndex(A[ELook::Body]) && Body->GetSkeletalMeshAsset() != Bodies[A[ELook::Body]].Get();
	Shown = A;
	if (bBody || (Bodies.IsValidIndex(A[ELook::Body]) && !Body->GetSkeletalMeshAsset())) Body->SetSkeletalMeshAsset(Bodies[A[ELook::Body]].LoadSynchronous());
	if (bHair) Part(Hair, UUCCosmeticComponent::HairAsset(A[ELook::HairStyle]));
	if (bBeard) Part(Beard, UUCCosmeticComponent::FacialHairAsset(A[ELook::FacialHair]));
	UUCCosmeticComponent::ApplyAppearance(Body, A, true);
	UUCCosmeticComponent::ApplyAppearance(Hair, A, true);
	UUCCosmeticComponent::ApplyAppearance(Beard, A, true);
}
void AUCCreatorStage::Focus(FName Group)
{
	if (Group == TEXT("body")) { CameraGoal = FVector(420, 0, 95); return; }
	const float Side = Group == TEXT("ears") ? 60.f : Group == TEXT("jaw") ? 25.f : 0.f;
	CameraGoal = FVector(Group == TEXT("eyes") || Group == TEXT("brows") ? 75.f : 100.f, Side, Group == TEXT("jaw") || Group == TEXT("mouth") ? 160.f : 166.f);
}
void AUCCreatorStage::Tick(float Dt)
{
	Super::Tick(Dt);
	const FVector At = FMath::VInterpTo(Camera->GetRelativeLocation(), CameraGoal, Dt, 6.f);
	Camera->SetRelativeLocationAndRotation(At, (FVector(0, 0, At.Z) - At).Rotation());
	Body->SetRelativeRotation(FRotator(0, FMath::FInterpTo(Body->GetRelativeRotation().Yaw, FRotator::NormalizeAxis(Yaw - 90.f), Dt, 10.f), 0));   // characters are modelled facing +Y
}

void UUCCreatorRow::Build(UUCCharacterCreator* InOwner, UPanelWidget* Into, int32 InIndex, bool bInLook, const FText& Label, int32 InOptions)
{
	Owner = InOwner; Index = InIndex; bLook = bInLook; Options = InOptions;
	UTextBlock* T = InOwner->WidgetTree->ConstructWidget<UTextBlock>(); T->SetText(Label); Into->AddChild(T);
	Slider = InOwner->WidgetTree->ConstructWidget<USlider>(); Into->AddChild(Slider);
	if (bLook && Options > 1) { Slider->SetStepSize(1.f / (Options - 1)); Slider->MouseUsesStep = true; }
	Slider->OnValueChanged.AddDynamic(this, &UUCCreatorRow::Changed);
	Slider->OnMouseCaptureBegin.AddDynamic(this, &UUCCreatorRow::Grabbed);
	Slider->OnControllerCaptureBegin.AddDynamic(this, &UUCCreatorRow::Grabbed);
	Slider->OnMouseCaptureEnd.AddDynamic(this, &UUCCreatorRow::Released);
	Slider->OnControllerCaptureEnd.AddDynamic(this, &UUCCreatorRow::Released);
}
void UUCCreatorRow::Read(const UCRules::FAppearance& A) { if (Slider) Slider->SetValue(bLook ? (Options > 1 ? A.Look[Index] / float(Options - 1) : A.Look[Index] / 255.f) : Owner->GetFace(Index)); }
void UUCCreatorRow::Changed(float V) { if (bLook) Owner->SetLook(Index, FMath::RoundToInt(V * (Options > 1 ? Options - 1 : 255))); else Owner->SetFace(Index, V); }
void UUCCreatorRow::Grabbed() { Owner->Focus(bLook ? (Index == static_cast<int32>(ELook::Body) || Index == static_cast<int32>(ELook::Tattoo) ? FName(TEXT("body")) : FName(TEXT("face"))) : FName(UTF8_TO_TCHAR(UCRules::FaceSliders()[Index].Group))); }
void UUCCreatorRow::Released() { Owner->CommitChange(); }

UUCCharacterCreator* UUCCharacterCreator::Open(AUCPlayerController* PC)
{
	if (!PC || !PC->IsLocalController()) return nullptr;
	UClass* Class = LoadClass<UUCCharacterCreator>(nullptr, TEXT("/Game/UC/UI/WBP_CharacterCreator.WBP_CharacterCreator_C"), nullptr, LOAD_Quiet | LOAD_NoWarn);
	UUCCharacterCreator* W = CreateWidget<UUCCharacterCreator>(PC, Class ? Class : StaticClass());
	UClass* StageClass = LoadClass<AUCCreatorStage>(nullptr, TEXT("/Game/UC/UI/BP_CreatorStage.BP_CreatorStage_C"), nullptr, LOAD_Quiet | LOAD_NoWarn);
	FActorSpawnParameters P; P.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	W->Stage = PC->GetWorld()->SpawnActor<AUCCreatorStage>(StageClass ? StageClass : AUCCreatorStage::StaticClass(), FVector(0, 0, 80000), FRotator::ZeroRotator, P);
	UCRules::FAppearance Saved;
	UCRules::FromHex(TCHAR_TO_UTF8(*UUCSettings::Get()->Appearance), Saved);
	W->Working = Saved; W->History = UCRules::FAppearanceHistory(Saved);
	W->AddToViewport(50);
	W->Refresh(); W->Focus(TEXT("face"));
	PC->PushInputContext(EUCInputContext::UI);
	PC->SetViewTarget(W->Stage);
	PC->SetShowMouseCursor(true);
	PC->SetInputMode(FInputModeGameAndUI().SetWidgetToFocus(W->TakeWidget()));
	return W;
}
void UUCCharacterCreator::Close()
{
	if (AUCPlayerController* PC = GetOwningPlayer<AUCPlayerController>())
	{
		PC->PopInputContext(EUCInputContext::UI);
		PC->SetShowMouseCursor(false);
		PC->SetInputMode(FInputModeGameOnly());
		if (PC->GetPawn()) PC->SetViewTarget(PC->GetPawn());
	}
	if (Stage) Stage->Destroy();
	Stage = nullptr;
	RemoveFromParent();
}
void UUCCharacterCreator::SetFace(int32 i, float Alpha)
{
	if (i < 0 || i >= UCRules::NumFaceSliders) return;
	const UCRules::FFaceSlider& S = UCRules::FaceSliders()[i];
	// Two straight halves with neutral in the middle, so the centre of every slider is the untouched face.
	const float T = FMath::Clamp(Alpha, 0.f, 1.f) * 2.f - 1.f;
	Working.Face[i] = UCRules::MorphToByte(T < 0.f ? -T * S.Min : T * S.Max);
	if (Stage) Stage->Show(Working);
}
float UUCCharacterCreator::GetFace(int32 i) const
{
	if (i < 0 || i >= UCRules::NumFaceSliders) return 0.5f;
	const UCRules::FFaceSlider& S = UCRules::FaceSliders()[i];
	const float V = UCRules::ByteToMorph(Working.Face[i]);
	return FMath::Clamp(0.5f + 0.5f * (V < 0.f ? -V / S.Min : V / S.Max), 0.f, 1.f);
}
void UUCCharacterCreator::SetLook(int32 Look, int32 Value)
{
	if (Look < 0 || Look >= static_cast<int32>(ELook::Count)) return;
	Working.Look[Look] = static_cast<uint8>(FMath::Clamp(Value, 0, 255));
	Working = UCRules::Sanitise(Working);
	if (Stage) Stage->Show(Working);
}
void UUCCharacterCreator::CommitChange() { History.Commit(Working); }
void UUCCharacterCreator::ApplyPreset(int32 i) { const auto& P = UCRules::AppearancePresets(); if (i < 0 || i >= static_cast<int32>(P.size())) return; Preset = i; Working = P[i]; History.Commit(Working); Refresh(); }
void UUCCharacterCreator::NextPreset() { ApplyPreset((Preset + 1) % static_cast<int32>(UCRules::AppearancePresets().size())); }
void UUCCharacterCreator::Randomise() { Working = UCRules::RandomAppearance(FMath::Rand32()); History.Commit(Working); Refresh(); }
void UUCCharacterCreator::Undo() { Working = History.Undo(); Refresh(); }
void UUCCharacterCreator::Redo() { Working = History.Redo(); Refresh(); }
void UUCCharacterCreator::ResetAll() { Working = UCRules::FAppearance(); History.Commit(Working); Refresh(); }
void UUCCharacterCreator::Focus(FName Group) { if (Stage) Stage->Focus(Group); }
void UUCCharacterCreator::Refresh() { if (Stage) Stage->Show(Working); for (UUCCreatorRow* R : Rows) R->Read(Working); }
void UUCCharacterCreator::Save()
{
	const FString Hex = UTF8_TO_TCHAR(UCRules::ToHex(UCRules::Sanitise(Working)).c_str());
	if (UUCSettings* S = Cast<UUCSettings>(UGameUserSettings::GetGameUserSettings())) { S->Appearance = Hex; S->SaveSettings(); }
	if (UUCBackendClient* B = GetGameInstance() ? GetGameInstance()->GetSubsystem<UUCBackendClient>() : nullptr; B && B->IsSignedIn())
	{
		TSharedRef<FJsonObject> J = MakeShared<FJsonObject>(); J->SetStringField(TEXT("appearance"), Hex);
		B->Call(TEXT("POST"), TEXT("/v1/appearance"), J, nullptr);
	}
	if (AUCPlayerController* PC = GetOwningPlayer<AUCPlayerController>()) PC->ServerSubmitAppearance(Hex);
	Close();
}
FReply UUCCharacterCreator::NativeOnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event)
{
	if (Stage && Event.IsMouseButtonDown(EKeys::RightMouseButton)) Stage->Turn(-Event.GetCursorDelta().X * 0.5f);
	return Super::NativeOnMouseMove(Geometry, Event);
}

void UUCCharacterCreator::AddButton(UPanelWidget* Into, const FText& Label, FName Function)
{
	UButton* B = WidgetTree->ConstructWidget<UButton>();
	UTextBlock* T = WidgetTree->ConstructWidget<UTextBlock>(); T->SetText(Label); B->AddChild(T);
	FScriptDelegate D; D.BindUFunction(this, Function); B->OnClicked.Add(D);
	Into->AddChild(B);
}
TSharedRef<SWidget> UUCCharacterCreator::RebuildWidget()
{
	if (WidgetTree && !WidgetTree->RootWidget)   // no Blueprint layout: build a plain one
	{
		UHorizontalBox* Root = WidgetTree->ConstructWidget<UHorizontalBox>(); WidgetTree->RootWidget = Root;
		USizeBox* Size = WidgetTree->ConstructWidget<USizeBox>(); Size->SetWidthOverride(420.f); Root->AddChild(Size);
		UBorder* Panel = WidgetTree->ConstructWidget<UBorder>(); Panel->SetBrushColor(FLinearColor(0.02f, 0.05f, 0.08f, 0.85f)); Panel->SetPadding(FMargin(20.f)); Size->AddChild(Panel);
		UScrollBox* List = WidgetTree->ConstructWidget<UScrollBox>(); Panel->AddChild(List);
		AddButton(List, LOCTEXT("Preset", "Next preset"), TEXT("NextPreset")); AddButton(List, LOCTEXT("Random", "Randomise"), TEXT("Randomise"));
		AddButton(List, LOCTEXT("Undo", "Undo"), TEXT("Undo")); AddButton(List, LOCTEXT("Redo", "Redo"), TEXT("Redo")); AddButton(List, LOCTEXT("Reset", "Reset"), TEXT("ResetAll"));
		const auto Row = [&](int32 i, bool bLook, const char* Name, int32 Options)
		{
			UUCCreatorRow* R = NewObject<UUCCreatorRow>(this);
			R->Build(this, List, i, bLook, FText::FromString(FName::NameToDisplayString(UTF8_TO_TCHAR(Name), false)), Options);
			Rows.Add(R);
		};
		for (int32 i = 0; i < static_cast<int32>(ELook::Count); ++i) Row(i, true, UCRules::LookRange(static_cast<ELook>(i)).Name, UCRules::LookRange(static_cast<ELook>(i)).Count);
		for (int32 i = 0; i < UCRules::NumFaceSliders; ++i) Row(i, false, UCRules::FaceSliders()[i].Morph, 0);
		AddButton(List, LOCTEXT("Save", "Save"), TEXT("Save")); AddButton(List, LOCTEXT("Cancel", "Close without saving"), TEXT("Close"));
	}
	return Super::RebuildWidget();
}
#undef LOCTEXT_NAMESPACE
