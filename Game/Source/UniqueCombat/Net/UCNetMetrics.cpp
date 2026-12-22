#include "Net/UCNetMetrics.h"
#include "Core/UCClasses.h"
#include "Core/UCLog.h"
#include "Engine/World.h"
#include "HttpServerModule.h"
#include "HttpPath.h"
#include "IHttpRouter.h"
#include "HttpServerResponse.h"
#include "Online/UCBackend.h"

void UUCNetMetrics::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	if (!IsRunningDedicatedServer()) return;
	const FString PortText = UCBackend::Env(TEXT("UC_METRICS_PORT")); const uint32 Port = PortText.IsEmpty() ? 9102 : static_cast<uint32>(FCString::Atoi(*PortText));
	Router = FHttpServerModule::Get().GetHttpRouter(Port, true);
	if (!Router) { UE_LOG(LogUCNet, Warning, TEXT("Metrics port %u is not available"), Port); return; }
	Route = Router->BindRoute(FHttpPath(TEXT("/metrics")), EHttpServerRequestVerbs::VERB_GET, FHttpRequestHandler::CreateLambda([this](const FHttpServerRequest&, const FHttpResultCallback& Done)
	{
		auto R = FHttpServerResponse::Create(Render(), TEXT("text/plain; version=0.0.4")); Done(MoveTemp(R)); return true;
	}));
	FHttpServerModule::Get().StartAllListeners();
}
void UUCNetMetrics::Deinitialize() { if (Router && Route.IsValid()) Router->UnbindRoute(Route); Super::Deinitialize(); }
void UUCNetMetrics::Count(const FString& Name, double Delta) { Counters.FindOrAdd(Name) += Delta; }
FString UUCNetMetrics::Render() const
{
	UCRules::FMetricsText M; const UWorld* W = GetGameInstance() ? GetGameInstance()->GetWorld() : nullptr;
	const AUCGameState* GS = W ? W->GetGameState<AUCGameState>() : nullptr;
	if (GS) { M.Gauge("uc_server_tick_ms", GS->ServerTickMs, "Server work per frame in milliseconds"); M.Gauge("uc_server_fps", GS->ServerFps, "Server frames per second"); M.Gauge("uc_players", GS->PlayerArray.Num(), "Connected players"); }
	for (const TPair<FString, double>& C : Counters) M.Counter(std::string("uc_") + TCHAR_TO_UTF8(*C.Key) + "_total", C.Value, "Counter");
	return UTF8_TO_TCHAR(M.Render().c_str());
}
