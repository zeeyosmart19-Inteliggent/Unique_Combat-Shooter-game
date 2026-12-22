# Data Schemas (DataAssets / JSON)

All gameplay data is authored as UPrimaryDataAsset or DataTable rows; backend uses the same field names in JSON.

## WeaponDefinition
id: string | displayName: text | category: enum(AssaultRifle,SMG,Shotgun,Sniper,Pistol,LMG,Explosive,Melee) | rarity: enum(Common,Uncommon,Rare,Epic,Legendary,Mythic) | fireMode: enum(Semi,Auto,Burst,Bolt,Pump) | delivery: enum(Hitscan,Projectile) | baseDamage: float | headshotMultiplier: float | limbMultiplier: float | rpm: float | magSize: int | reloadTime: float | tacticalReloadTime: float | spreadBase: float | spreadPerShot: float | spreadRecovery: float | adsSpreadMultiplier: float | recoilPattern: softref | recoilRandomness: float | effectiveRange: float | maxRange: float | damageFalloff: curve | pelletCount: int | ammoType: enum | equipTime: float | structureDamageMultiplier: float | skeletalMesh: softref | montages: map | sounds: softref | vfx: softref

## ItemDefinition
id | displayName | type: enum(Weapon,Ammo,Heal,Shield,Throwable,Material,Utility) | rarity | stackLimit: int | icon: softref | worldMesh: softref | useTime: float | useEffect: softref(GameplayEffect) | weaponRef: optional id

## LootTable
id | region: enum | tier: enum(Low,Medium,High) | entries[]: { itemId, weight: float, rarityWeights: map<rarity,float>, minCount: int, maxCount: int } | rolls: int

## CosmeticDefinition
id | type: enum(Outfit,Backpack,Glider,Tool,WeaponWrap,Emote,VictoryAnim,Contrail,Banner) | displayName | rarity | assets: softrefs | priceSoft: int | pricePremium: int | availability: enum(Shop,BattlePass,Achievement,Event) | releaseDate: iso8601 | gameplayNeutral: bool (must be true)

## PlayerProfile
playerId: uuid | username: string | level: int | xp: int | wins: int | eliminations: int | deaths: int | matches: int | favoriteMode: enum | equipped: map<slot,cosmeticId> | achievements: string[] | createdAt: iso8601

## MatchResult
matchId: uuid | mode: enum | seed: int64 | startedAt/endedAt: iso8601 | serverBuild: string | players[]: { playerId, teamId, placement: int, eliminations: int, assists: int, damageDealt: float, survivalSeconds: int, accuracy: float } | signature: string (HMAC from game server)
