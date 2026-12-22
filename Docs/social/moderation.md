# Moderation

Source: `Services/social/moderation.mjs`, `Services/social/chat.mjs`. Tests: `social.test.mjs`, `exploits.test.mjs` EX-05.

* Roles: viewer, moderator, senior moderator, admin; every action needs a role and writes an audit row with who, what, why.
* Reports are deduplicated per reporter and target, and limited per day so the queue cannot be flooded.
* Sanctions: warning, mute (hours or days), suspension, permanent; every sanction has a reason, an expiry and an appeal path. Appeals are reviewed by a different person than the one who sanctioned.
* Chat filter: text is folded (accents, lookalike letters, leetspeak, spacing, hidden characters) before matching; an innocent-words list avoids false hits. The banned-word list in the code is a **starter list only**: moderators in each language must own the real list.
* Shadow mute: a muted player still sees their own messages, others do not. Used for spam waves.
* Not built: the moderation dashboard UI, languages other than English for the filter, automated review of voice.
