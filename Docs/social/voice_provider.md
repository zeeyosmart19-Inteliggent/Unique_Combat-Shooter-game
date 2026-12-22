# Voice chat: provider decision

Status: **decision document only. No voice SDK is integrated and no provider account exists.** Prices change; every price below must be confirmed with the provider before a contract.

## Options

| | Unity Vivox | Agora | Epic Online Services Voice (RTC) | Self-hosted (LiveKit/Mumble style) |
|---|---|---|---|---|
| Unreal support | Plugin exists | Plugin exists | Built into EOS SDK | Own client code |
| Cost model | Per concurrent user or per minute, free tier exists | Per minute, free monthly allowance | Reported to be free for EOS titles; verify the current terms | Servers and bandwidth are yours |
| Moderation tools | Report/mute hooks, text chat too | Own tooling | Mute/block through the SDK | You build everything |
| Console support | Yes | Yes | Yes | Work per platform |
| Risk | Vendor lock-in | Vendor lock-in | Tied to EOS accounts | Staff and on-call load |

## Recommendation

Use **EOS Voice** if the game also adopts EOS for anti-cheat (Easy Anti-Cheat) and cross-platform identity, because one SDK and one account link cover both. Use **Vivox** if EOS is not adopted. Do not self-host for launch. This is a recommendation for you to decide; it depends on commercial terms I cannot check from here.

## Rules whatever the provider

* Voice defaults: team channel only, push to talk on mobile, open mic option on PC, off for accounts under the age set by the privacy policy.
* A player blocked by someone is never in that person's channel; the server removes them from the channel list (`Services/social` already answers `canChat`).
* Reports include the channel id and a time window so moderators can request the audio from the provider where the contract allows it.
* Voice never carries gameplay information the game state cannot; positional voice is not used in battle royale modes.
* Audio recording and retention need a lawyer's text in the privacy policy ([privacy.md](../security/privacy.md)).
