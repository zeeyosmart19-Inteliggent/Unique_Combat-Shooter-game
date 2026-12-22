// Phase 15 tests (the game-server side of the backend contract). Vectors were produced by Services/ (node) and must match byte for byte.
#include "Rules/JoinTicket.h"
static void Ticket15() {
	const std::string Key = "khp239IbTcPJAWZlg7WDGnztjZFw-tIKd1_tcSNtH0E", Tok = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJtaWQiOiJtYXRjaC0xIiwicGlkIjoicGxheWVyLTciLCJ0ZWFtIjozLCJqdGkiOiJqdGktMSIsImlhdCI6MTc2NjIyNDgwMCwiZXhwIjoxNzY2MjI0OTIwfQ.LmjjRhxM3SJLuQFH6YRlfm1Cj44qWJ9wXcAPz7Oo_oo";
	std::set<std::string> Seen; FTicketClaims C;
	OK(VerifyJoinTicket(Tok, Key, "match-1", 1766224800, Seen, C) == ETicket::Ok && C.Player == "player-7" && C.Team == 3 && C.Jti == "jti-1");   // made by the node service
	OK(VerifyJoinTicket(Tok, Key, "match-1", 1766224800, Seen, C) == ETicket::Duplicate);
	std::set<std::string> S2; OK(VerifyJoinTicket(Tok, Key, "match-2", 1766224800, S2, C) == ETicket::WrongMatch && VerifyJoinTicket(Tok, Key, "match-1", 1766224921, S2, C) == ETicket::Expired && VerifyJoinTicket(Tok, Key, "match-1", 1766224920, S2, C) == ETicket::Ok);
	std::set<std::string> S3; std::string Bad = Tok; Bad[Bad.size() - 3] = Bad[Bad.size() - 3] == 'A' ? 'B' : 'A'; OK(VerifyJoinTicket(Bad, Key, "match-1", 0, S3, C) == ETicket::BadSignature && VerifyJoinTicket(Tok, "other-key", "match-1", 0, S3, C) == ETicket::BadSignature);
	std::string Forged = Tok; Forged[Forged.find('.') + 5] ^= 1; OK(VerifyJoinTicket(Forged, Key, "match-1", 0, S3, C) == ETicket::BadSignature);   // changing the claims breaks the signature
	for (const char* J : {"", "a", "a.b", "a.b.c.d", "...", "..x"}) OK(VerifyJoinTicket(J, Key, "match-1", 0, S3, C) != ETicket::Ok);
	std::string D; OK(Base64UrlDecode("aGVsbG8", D) && D == "hello" && Base64UrlEncode("hello") == "aGVsbG8" && !Base64UrlDecode("a+b", D) && Base64UrlEncode("") == "");
}
static void Results15() {
	std::vector<FResultRow> Rows = {{"b", 2, 1, 300}, {"a", 1, 5, 600}};   // signed by Services/results with the same key
	OK(SignResult("server-key-for-tests", "match-1", Rows) == "89d788a36336d89e6d9939a01539b021ac9bfbc58d7d9b07e023270d8fd057d5");
	OK(ResultIdempotencyKey("match-1", Rows) == "2e988d87c1c3dcee885709fc69da826b");
}
static void Phase15() { Ticket15(); Results15(); }
