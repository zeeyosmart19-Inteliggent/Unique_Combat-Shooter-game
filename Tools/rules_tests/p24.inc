// Phase 24 tests: the exploit cases that can be tested without the engine (flooding, spoofed shots, bad numbers).
static void Exploits24() {
	// EX-10..16: the buckets used by the new limits. 10000 calls in one second let through only what a human could do.
	struct B { double Cap, Rate; const char* Name; } Buckets[] = {{10, 10, "inventory"}, {3, 0.5, "emote"}, {4, 1, "seat"}, {2, 0.5, "airship"}, {4, 2, "pose"}, {5, 5, "cycle"}, {3, 1, "use"}};
	for (const B& X : Buckets) { FTokenBucket T(X.Cap, X.Rate); int Ok = 0; for (int I = 0; I < 10000; ++I) Ok += T.Take(I * 0.0001); OK(Ok <= X.Cap + X.Rate * 1.0 + 1); OK(Ok >= X.Cap);
		int Later = 0; for (int I = 0; I < 10; ++I) Later += T.Take(1000 + I * 0.0001); OK(Later >= 1 && Later <= X.Cap); }   // after a long pause it recovers, never more than its capacity
	FTokenBucket Fwd(5, 5); OK(Fwd.Take(10)); OK(Fwd.Take(5)); OK(Fwd.Take(5)); // a clock that goes backwards must not mint tokens
	{ FTokenBucket Back(2, 1); int N = 0; for (int I = 0; I < 100; ++I) N += Back.Take(10 - I * 0.05); OK(N <= 3); }
	// shots: NaN, huge or non-unit directions and far-away origins are refused
	OK(IsShotPlausible(10, 1, 0, 0)); OK(!IsShotPlausible(10, std::nan(""), 0, 0)); OK(!IsShotPlausible(10, 5, 5, 5)); OK(!IsShotPlausible(500, 1, 0, 0)); OK(!IsShotPlausible(std::nan(""), 1, 0, 0)); OK(!IsShotPlausible(10, 0, 0, 0));
	// inventory bounds used by the new index checks
	UCRules::FInventoryRules Inv; OK(!Inv.Swap(-1, 2)); OK(!Inv.Swap(0, 999)); OK(Inv.Remove(-1, 1).ItemId == 0); OK(Inv.Remove(999, 1).ItemId == 0);
}
static void Phase24() { Exploits24(); }
