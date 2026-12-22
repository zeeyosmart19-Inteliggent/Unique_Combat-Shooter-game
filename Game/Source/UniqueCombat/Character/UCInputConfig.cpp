#include "Character/UCInputConfig.h"
#include "Core/UCClasses.h"
#include "Core/UCLog.h"
#include "Core/UCSettings.h"
#include "Engine/LocalPlayer.h"
#include "EnhancedInputSubsystems.h"
#include "EnhancedPlayerInput.h"
#include "InputMappingContext.h"
#include "PlayerMappableKeySettings.h"
#include "Rules/Input.h"
#include "UObject/StrongObjectPtr.h"
static_assert(static_cast<int>(EUCInputContext::Count) == static_cast<int>(UCRules::EInputContext::Count) && static_cast<int>(EUCInputContext::UI) == static_cast<int>(UCRules::EInputContext::UI), "Context lists differ");

void UUCInputAction::MakeMappable(FName Name)
{
	PlayerMappableKeySettings = NewObject<UPlayerMappableKeySettings>(this);
	PlayerMappableKeySettings->Name = Name;
	PlayerMappableKeySettings->DisplayName = FText::FromString(FName::NameToDisplayString(Name.ToString(), false));   // the settings screen replaces this with localised text
}

const UInputAction* UUCInputConfig::Find(FName Action) const
{
	if (const TObjectPtr<UInputAction>* A = Actions.Find(Action)) return *A;
	// Hand-made assets from before the named list.
	const TPair<const TCHAR*, const UInputAction*> Old[] = {{TEXT("MoveStick"), Move}, {TEXT("LookMouse"), Look}, {TEXT("Jump"), Jump}, {TEXT("Sprint"), Sprint}, {TEXT("Crouch"), Crouch}, {TEXT("Aim"), Aim}, {TEXT("SwapShoulder"), SwapShoulder}, {TEXT("Deploy"), Deploy}};
	for (const auto& P : Old) if (Action == P.Key) return P.Value;
	return nullptr;
}
UInputMappingContext* UUCInputConfig::FindContext(EUCInputContext Context) const
{
	if (const TObjectPtr<UInputMappingContext>* C = Contexts.Find(Context)) return *C;
	return Context == EUCInputContext::Ground ? GroundContext.Get() : nullptr;
}
UUCInputConfig* UUCInputConfig::GetDefaultConfig()
{
	static TStrongObjectPtr<UUCInputConfig> Shared;
	if (Shared) return Shared.Get();
	UUCInputConfig* C = NewObject<UUCInputConfig>(GetTransientPackage(), TEXT("UCDefaultInput"));
	for (int32 i = 0; i < static_cast<int32>(EUCInputContext::Count); ++i)
		C->Contexts.Add(static_cast<EUCInputContext>(i), NewObject<UInputMappingContext>(C, *FString::Printf(TEXT("IMC_%d"), i)));
	for (const UCRules::FBinding& B : UCRules::DefaultBindings())
	{
		const FName Name(UTF8_TO_TCHAR(B.Action));
		TObjectPtr<UInputAction>& A = C->Actions.FindOrAdd(Name);
		if (!A)
		{
			UUCInputAction* New = NewObject<UUCInputAction>(C, Name);
			New->ValueType = B.Kind == UCRules::EActionKind::Button ? EInputActionValueType::Boolean : EInputActionValueType::Axis2D;
			if (B.bRebindable) New->MakeMappable(Name);
			A = New;
		}
		UInputMappingContext* Context = C->Contexts[static_cast<EUCInputContext>(B.Context)];
		for (const char* Key : {B.Key, B.Pad})   // keyboard first, so it takes the first slot
		{
			if (!*Key) continue;
			FEnhancedActionKeyMapping& M = Context->MapKey(A, FKey(UTF8_TO_TCHAR(Key)));
			if (B.Kind == UCRules::EActionKind::Mouse) { UInputModifierNegate* Flip = NewObject<UInputModifierNegate>(Context); Flip->bX = Flip->bZ = false; M.Modifiers.Add(Flip); }
			if (B.Kind == UCRules::EActionKind::Stick) { UUCStickModifier* S = NewObject<UUCStickModifier>(Context); S->bLook = Name == TEXT("LookStick"); M.Modifiers.Add(S); }
		}
	}
	C->GroundContext = C->Contexts[EUCInputContext::Ground];
	Shared.Reset(C);
	return C;
}

FInputActionValue UUCStickModifier::ModifyRaw_Implementation(const UEnhancedPlayerInput* PlayerInput, FInputActionValue Value, float DeltaTime)
{
	const UUCSettings* S = UUCSettings::Get();
	const FVector2D In = Value.Get<FVector2D>();
	const UCRules::FStick2 Out = UCRules::StickResponse(In.X, In.Y, S->StickDeadZone, bLook ? S->StickCurve : 1.f);
	float Scale = 1.f;
	if (bLook)
	{
		Scale = S->StickLookRate * 60.f * DeltaTime;   // same turn speed at any frame rate
		const AUCPlayerController* PC = PlayerInput ? Cast<AUCPlayerController>(PlayerInput->GetOuter()) : nullptr;
		if (PC && PC->AimAssistScale) Scale *= FMath::Clamp(PC->AimAssistScale(), 0.2f, 1.f);   // may only slow the camera, never steer it
	}
	return FInputActionValue(FVector2D(Out.X, Out.Y) * Scale);
}

UUCInputSettings* UUCInputSettings::Get(const APlayerController* PC)
{
	const ULocalPlayer* LP = PC ? PC->GetLocalPlayer() : nullptr;
	const UEnhancedInputLocalPlayerSubsystem* S = LP ? LP->GetSubsystem<UEnhancedInputLocalPlayerSubsystem>() : nullptr;
	return S ? Cast<UUCInputSettings>(S->GetUserSettings()) : nullptr;
}
bool UUCInputSettings::Find(FName Action, bool bGamepad, FPlayerKeyMapping& Out) const
{
	const UEnhancedPlayerMappableKeyProfile* P = GetCurrentKeyProfile();
	const FKeyMappingRow* Row = P ? P->FindKeyMappingRow(Action) : nullptr;
	if (Row) for (const FPlayerKeyMapping& M : Row->Mappings) if (M.GetDefaultKey().IsGamepadKey() == bGamepad) { Out = M; return true; }
	return false;
}
FKey UUCInputSettings::GetKey(FName Action, bool bGamepad) const { FPlayerKeyMapping M; return Find(Action, bGamepad, M) ? M.GetCurrentKey() : FKey(); }
bool UUCInputSettings::Map(FName Action, bool bGamepad, FKey Key)
{
	FPlayerKeyMapping M;
	if (!Find(Action, bGamepad, M)) return false;
	FMapPlayerKeyArgs Args; Args.MappingName = Action; Args.Slot = M.GetSlot(); Args.NewKey = Key;
	FGameplayTagContainer Failure;
	MapPlayerKey(Args, Failure);
	if (!Failure.IsEmpty()) UE_LOG(LogUCUI, Warning, TEXT("Rebind %s failed: %s"), *Action.ToString(), *Failure.ToString());
	return Failure.IsEmpty();
}
EUCRebindResult UUCInputSettings::Rebind(FName Action, FKey NewKey, bool bSwap, FName& OutConflict)
{
	OutConflict = NAME_None;
	const std::string Name(TCHAR_TO_UTF8(*Action.ToString())), Key(TCHAR_TO_UTF8(*NewKey.GetFName().ToString()));
	if (!UCRules::IsRebindable(Name)) return EUCRebindResult::NotRebindable;
	if (!NewKey.IsValid() || !NewKey.IsBindableInBlueprints() || NewKey.IsAxis2D() || UCRules::IsReservedKey(Key)) return EUCRebindResult::ReservedKey;
	const bool bPad = NewKey.IsGamepadKey();
	const FKey Old = GetKey(Action, bPad);
	if (!Old.IsValid()) return EUCRebindResult::NotRebindable;   // this action has no binding on that device
	const std::string Clash = UCRules::FindConflict(Name, Key, [this](const UCRules::FBinding& B, bool bGamepad)
	{
		const FKey K = GetKey(UTF8_TO_TCHAR(B.Action), bGamepad);
		return K.IsValid() ? std::string(TCHAR_TO_UTF8(*K.GetFName().ToString())) : std::string();
	});
	if (!Clash.empty())
	{
		OutConflict = UTF8_TO_TCHAR(Clash.c_str());
		if (!bSwap || !UCRules::IsRebindable(Clash)) return EUCRebindResult::Conflict;
		if (!Map(OutConflict, bPad, Old)) return EUCRebindResult::Failed;
	}
	const bool bOk = Map(Action, bPad, NewKey);
	if (!bOk && !OutConflict.IsNone()) Map(OutConflict, bPad, NewKey);   // undo the half-finished swap
	Store();
	return bOk ? EUCRebindResult::Ok : EUCRebindResult::Failed;
}
void UUCInputSettings::ResetAction(FName Action)
{
	for (const bool bPad : {false, true}) { FPlayerKeyMapping M; if (Find(Action, bPad, M)) Map(Action, bPad, M.GetDefaultKey()); }
	Store();
}
void UUCInputSettings::ResetAll() { for (const UCRules::FBinding& B : UCRules::DefaultBindings()) if (B.bRebindable) for (const bool bPad : {false, true}) { FPlayerKeyMapping M; if (Find(UTF8_TO_TCHAR(B.Action), bPad, M)) Map(UTF8_TO_TCHAR(B.Action), bPad, M.GetDefaultKey()); } Store(); }
void UUCInputSettings::Store() { ApplySettings(); AsyncSaveSettings(); }
